import type { Attempt, MockFormat, MockSettings, PracticeQuestion, QuestionDifficulty, StudySession, Topic } from './models'
import { attemptScore } from './study'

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

/** Split `total` across keys in proportion to `weights`, keeping every share within its available count. */
export function apportion<K extends string | number>(total: number, weights: ReadonlyMap<K, number>): Map<K, number> {
  const sum = [...weights.values()].reduce((left, right) => left + right, 0)
  const target = Math.min(total, sum)
  const shares = [...weights].map(([key, weight]) => {
    const exact = sum ? target * weight / sum : 0
    return { key, weight, count: Math.min(weight, Math.floor(exact)), rest: exact - Math.floor(exact) }
  })
  let left = target - shares.reduce((count, share) => count + share.count, 0)
  while (left > 0) {
    const open = shares.filter((share) => share.count < share.weight).sort((a, b) => b.rest - a.rest || b.weight - a.weight)
    if (!open.length) break
    for (const share of open) {
      if (left === 0) break
      share.count++
      share.rest = 0
      left--
    }
  }
  return new Map(shares.map(({ key, count }) => [key, count]))
}

/**
 * Pick a fixed mock exam: categories in proportion to the bank, roughly 25/50/25 easy/medium/hard inside each,
 * unseen questions first when asked, then shuffled.
 */
export function buildMockQuestions(
  questions: readonly PracticeQuestion[],
  topics: readonly Topic[],
  count: number,
  { seen = new Set<string>(), preferUnseen = true, random = Math.random }: { seen?: ReadonlySet<string>; preferUnseen?: boolean; random?: () => number } = {},
): PracticeQuestion[] {
  const categoryOf = new Map(topics.map((topic) => [topic.id, topic.categoryId]))
  const byCategory = new Map<string, PracticeQuestion[]>()
  for (const question of questions) {
    const category = categoryOf.get(question.topicIds[0]) ?? 'other'
    byCategory.set(category, [...(byCategory.get(category) ?? []), question])
  }
  const perCategory = apportion(count, new Map([...byCategory].map(([key, list]) => [key, list.length])))
  const ordered = (list: readonly PracticeQuestion[]) => {
    const mixed = shuffle(list, random)
    return preferUnseen ? [...mixed.filter(({ id }) => !seen.has(id)), ...mixed.filter(({ id }) => seen.has(id))] : mixed
  }

  const picked: PracticeQuestion[] = []
  for (const [category, list] of byCategory) {
    const want = perCategory.get(category) ?? 0
    const easy = Math.round(want * difficultyMix[1])
    const hard = Math.round(want * difficultyMix[3])
    const target: Record<QuestionDifficulty, number> = { 1: easy, 2: want - easy - hard, 3: hard }
    const chosen = ([1, 2, 3] as const).flatMap((level) => ordered(list.filter(({ difficulty }) => difficulty === level)).slice(0, target[level]))
    const missing = want - chosen.length
    if (missing > 0) chosen.push(...ordered(list.filter((question) => !chosen.includes(question))).slice(0, missing))
    picked.push(...chosen.slice(0, want))
  }
  return shuffle(picked, random)
}

export function mockDeadline(settings: MockSettings) {
  return Date.parse(settings.startedAt) + settings.durationMinutes * 60_000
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

/** Self-set bands on partial-credit percent; not a pass prediction. */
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
    const question = questions.find(({ id, revision }) => id === item.questionId && revision === item.questionRevision)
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
