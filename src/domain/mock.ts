import type { Attempt, ClientNeed, MockFormat, MockSettings, PracticeQuestion, QuestionDifficulty, StudySession } from './models'
import { clientNeeds } from './question-labels'
import { attemptScore, scoreSelection } from './study'

export const mockFormats: Record<MockFormat, { label: string; questions: number; minutes: number }> = {
  mini: { label: '미니', questions: 25, minutes: 35 },
  standard: { label: '표준', questions: 75, minutes: 105 },
  full: { label: '실전', questions: 85, minutes: 120 },
}

export const mockFormatIds = Object.keys(mockFormats) as MockFormat[]

const difficultyMix: Record<QuestionDifficulty, number> = { 1: 0.25, 2: 0.5, 3: 0.25 }

function shuffle<T>(values: readonly T[], random: () => number): T[] {
  const copy = [...values]
  for (let index = copy.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1))
    ;[copy[index], copy[swap]] = [copy[swap], copy[index]]
  }
  return copy
}

/**
 * Split `total` by weight (largest remainder) without giving any key more than its cap;
 * what a capped key cannot take goes to the others in proportion to their weights.
 */
export function allocate<K>(total: number, entries: readonly { key: K; weight: number; cap: number }[]): Map<K, number> {
  const result = new Map(entries.map(({ key }) => [key, 0]))
  let left = Math.min(total, entries.reduce((sum, { cap }) => sum + cap, 0))
  while (left > 0) {
    const open = entries.filter(({ key, cap, weight }) => (result.get(key) ?? 0) < cap && weight > 0)
    const pool = open.length ? open : entries.filter(({ key, cap }) => (result.get(key) ?? 0) < cap)
    const weightSum = pool.reduce((sum, { weight }) => sum + (open.length ? weight : 1), 0)
    const shares = pool.map((entry) => {
      const exact = left * (open.length ? entry.weight : 1) / weightSum
      const room = entry.cap - (result.get(entry.key) ?? 0)
      return { entry, whole: Math.min(room, Math.floor(exact)), rest: exact - Math.floor(exact), room }
    })
    let given = shares.reduce((sum, { whole }) => sum + whole, 0)
    for (const share of shares) result.set(share.entry.key, (result.get(share.entry.key) ?? 0) + share.whole)
    if (given === 0) {
      // Hand out single items by largest remainder so small totals still spread out.
      const order = [...shares].filter(({ room, whole }) => room > whole).sort((a, b) => b.rest - a.rest || b.entry.weight - a.entry.weight)
      for (const share of order) {
        if (given === left) break
        result.set(share.entry.key, (result.get(share.entry.key) ?? 0) + 1)
        given++
      }
    }
    left -= given
  }
  return result
}

/**
 * Pick a fixed mock exam: NCSBN Client Needs areas weighted by the test plan, roughly 25/50/25
 * easy/medium/hard inside each area, unseen questions first when asked, then shuffled.
 */
export function buildMockQuestions(
  questions: readonly PracticeQuestion[],
  count: number,
  { seen = new Set<string>(), preferUnseen = true, random = Math.random }: { seen?: ReadonlySet<string>; preferUnseen?: boolean; random?: () => number } = {},
): PracticeQuestion[] {
  const byNeed = new Map<ClientNeed, PracticeQuestion[]>()
  for (const question of questions) byNeed.set(question.clientNeed, [...(byNeed.get(question.clientNeed) ?? []), question])
  const perNeed = allocate(count, clientNeeds.map(({ id, weight }) => ({ key: id, weight, cap: byNeed.get(id)?.length ?? 0 })))
  const ordered = (list: readonly PracticeQuestion[]) => {
    const mixed = shuffle(list, random)
    return preferUnseen ? [...mixed.filter(({ id }) => !seen.has(id)), ...mixed.filter(({ id }) => seen.has(id))] : mixed
  }

  // Aim for the difficulty mix across the whole exam: each area leans toward the levels still short.
  const target = allocate(count, ([1, 2, 3] as const).map((level) => ({ key: level, weight: difficultyMix[level], cap: count })))
  const taken = new Map<QuestionDifficulty, number>([[1, 0], [2, 0], [3, 0]])
  const picked: PracticeQuestion[] = []
  const needsInOrder = [...byNeed.keys()].sort((left, right) => (perNeed.get(left) ?? 0) - (perNeed.get(right) ?? 0))
  for (const need of needsInOrder) {
    const list = byNeed.get(need) ?? []
    const want = perNeed.get(need) ?? 0
    const levels = ([1, 2, 3] as const).map((level) => ordered(list.filter(({ difficulty }) => difficulty === level)))
    const short = ([1, 2, 3] as const).map((level) => Math.max(0, (target.get(level) ?? 0) - (taken.get(level) ?? 0)))
    const anyShort = short.some((value) => value > 0)
    const plan = allocate(want, ([1, 2, 3] as const).map((level, index) => ({
      key: level, weight: anyShort ? short[index] : difficultyMix[level], cap: levels[index].length,
    })))
    for (const [index, level] of ([1, 2, 3] as const).entries()) {
      const chosen = levels[index].slice(0, plan.get(level) ?? 0)
      taken.set(level, (taken.get(level) ?? 0) + chosen.length)
      picked.push(...chosen)
    }
  }
  return shuffle(picked, random)
}

export function mockDeadline(settings: MockSettings) {
  return Date.parse(settings.startedAt) + settings.durationMinutes * 60_000
}

/**
 * A clock for the mock timer that ignores the device clock being moved.
 * Within a tab it counts with the monotonic performance clock; across reloads it never
 * goes back before the furthest point already reached (kept per exam in localStorage).
 */
export function steadyClock(startedAt: string, storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, wall = Date.now(), perf = () => performance.now()) {
  const key = `nclex-mock-seen:${startedAt}`
  const seen = Number(storage?.getItem(key)) || 0
  const anchorWall = Math.max(wall, seen)
  const anchorPerf = perf()
  let saved = 0
  return () => {
    const now = anchorWall + (perf() - anchorPerf)
    if (now - saved >= 5000) {
      saved = now
      try { storage?.setItem(key, String(Math.round(now))) } catch { /* storage full or blocked: the in-tab clock still works */ }
    }
    return now
  }
}

export function remainingMs(settings: MockSettings, now = Date.now()) {
  return Math.max(0, mockDeadline(settings) - now)
}

export function formatClock(ms: number) {
  const total = Math.ceil(ms / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total % 3600 / 60)
  const seconds = total % 60
  const pad = (value: number) => String(value).padStart(2, '0')
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
}

/** End a timed-out mock: unanswered items become skipped and the session completes. */
export function expireMockSession(session: StudySession, endedAt = new Date().toISOString()): StudySession {
  if (session.status !== 'active') return session
  return {
    ...session,
    status: 'completed',
    endedAt,
    items: session.items.map((item) => item.state === 'pending' ? { ...item, state: 'skipped', draftOptionIds: [] } : item),
  }
}

export type Readiness = { label: string; tone: 'ready' | 'close' | 'practice' }

/** Self-set bands on the exact (unrounded) partial-credit percent; not a pass prediction. */
export function readiness(percent: number): Readiness {
  if (percent >= 75) return { label: '준비됨', tone: 'ready' }
  if (percent >= 65) return { label: '거의 준비됨', tone: 'close' }
  return { label: '더 연습 필요', tone: 'practice' }
}

export interface ScoreGroup { key: string; label: string; earned: number; max: number; count: number }

/** Points per group (category or difficulty); unanswered items count as 0 of their full marks. */
export function scoreBy(
  session: StudySession,
  attempts: readonly Attempt[],
  questions: readonly PracticeQuestion[],
  groupOf: (question: PracticeQuestion) => { key: string; label: string },
): ScoreGroup[] {
  const byItem = new Map(attempts.map((attempt) => [attempt.itemId, attempt]))
  const groups = new Map<string, ScoreGroup>()
  for (const item of session.items) {
    if (item.state === 'unavailable') continue
    // A revised question still counts toward an old report; stored points keep its original score.
    const question = questions.find(({ id, revision }) => id === item.questionId && revision === item.questionRevision)
      ?? questions.find(({ id }) => id === item.questionId)
    if (!question) continue
    const attempt = byItem.get(item.id)
    const full = question.kind === 'single_select' ? 1 : question.correctOptionIds.length
    const score = attempt ? attemptScore(attempt, question) : { points: 0, maxPoints: full }
    const { key, label } = groupOf(question)
    const group = groups.get(key) ?? { key, label, earned: 0, max: 0, count: 0 }
    groups.set(key, { ...group, earned: group.earned + score.points, max: group.max + score.maxPoints, count: group.count + 1 })
  }
  return [...groups.values()]
}

export function percentOf({ earned, max }: { earned: number; max: number }) {
  return max ? Math.round(earned / max * 100) : 0
}

function requireActive(session: StudySession, itemId: string) {
  const item = session.items.find(({ id }) => id === itemId)
  if (session.status !== 'active' || !item || item.state === 'unavailable') throw new Error('이동할 수 없는 문항이에요.')
  return item
}

/** Review mode: jump to any answerable item. */
export function goToItem(session: StudySession, itemId: string): StudySession {
  requireActive(session, itemId)
  return { ...session, currentItemId: itemId }
}

export function toggleFlag(session: StudySession, itemId: string): StudySession {
  const target = requireActive(session, itemId)
  return { ...session, items: session.items.map((item) => item.id === itemId ? { ...item, flagged: !target.flagged } : item) }
}

export function reviewCounts(session: StudySession) {
  const items = session.items.filter(({ state }) => state !== 'unavailable')
  return {
    total: items.length,
    answered: items.filter(({ draftOptionIds }) => draftOptionIds.length > 0).length,
    flagged: items.filter(({ flagged }) => flagged).length,
  }
}

/** Review mode final submit: every drafted answer is graded at once; items left blank are skipped. */
export function gradeMockAnswers(
  session: StudySession,
  questions: readonly PracticeQuestion[],
  endedAt = new Date().toISOString(),
): { session: StudySession; attempts: Attempt[] } {
  if (session.status !== 'active') throw new Error('이미 끝난 모의고사예요.')
  const attempts: Attempt[] = []
  const items = session.items.map((item) => {
    if (item.state !== 'pending') return item
    const question = questions.find(({ id, revision }) => id === item.questionId && revision === item.questionRevision)
    if (!question || !item.draftOptionIds.length) return { ...item, state: 'skipped' as const, draftOptionIds: [] }
    const { points, maxPoints } = scoreSelection(question, item.draftOptionIds)
    attempts.push({
      sessionId: session.id,
      itemId: item.id,
      questionId: item.questionId,
      questionRevision: item.questionRevision,
      selectedOptionIds: [...item.draftOptionIds],
      outcome: points === maxPoints ? 'correct' : 'incorrect',
      submittedAt: endedAt,
      scoringRuleVersion: 2,
      points,
      maxPoints,
    })
    return { ...item, state: 'graded' as const }
  })
  return { session: { ...session, items, status: 'completed', endedAt }, attempts }
}
