import { groupStats, latestPerQuestion, minSolvedForVerdict, percent } from './analytics'
import type { Fact } from './analytics'
import type { ClientNeed, PracticeQuestion } from './models'
import { clientNeedLabels, clientNeeds, difficultyLabels } from './question-labels'
import { intervalForStreak } from './today-review'

export type RecommendationKind = 'missed' | 'weak' | 'due' | 'coverage' | 'level-up' | 'bookmarked' | 'starter'

export interface Recommendation {
  kind: RecommendationKind
  /** Short chip text, e.g. "최근 오답". */
  chip: string
  title: string
  /** One sentence on why, built from the user's own numbers. */
  reason: string
  questions: PracticeQuestion[]
}

/** How much the user wants each kind of card: 0 off, 1 normal, 2 first and twice as much in the mixed set. */
export type RecommendWeight = 0 | 1 | 2
export type TunableKind = Exclude<RecommendationKind, 'starter'>
export const tunableKinds: readonly { kind: TunableKind; label: string }[] = [
  { kind: 'missed', label: '최근 오답' },
  { kind: 'weak', label: '약한 영역' },
  { kind: 'due', label: '복습 시기' },
  { kind: 'coverage', label: '덜 푼 영역' },
  { kind: 'level-up', label: '난이도 올리기' },
  { kind: 'bookmarked', label: '북마크' },
]
export interface RecommendSettings { size: 5 | 10 | 20; weights: Record<TunableKind, RecommendWeight> }
export const defaultRecommendSettings: RecommendSettings = {
  size: 10,
  weights: { missed: 1, weak: 1, due: 1, coverage: 1, 'level-up': 1, bookmarked: 1 },
}

/** Reads saved settings, falling back field by field so an old or broken value never breaks the page. */
export function parseRecommendSettings(raw: unknown): RecommendSettings {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Partial<RecommendSettings>
  const size = value.size === 5 || value.size === 20 ? value.size : 10
  const weights = { ...defaultRecommendSettings.weights }
  for (const { kind } of tunableKinds) {
    const weight = value.weights?.[kind]
    if (weight === 0 || weight === 1 || weight === 2) weights[kind] = weight
  }
  return { size, weights }
}

export interface RecommendInput {
  questions: readonly PracticeQuestion[]
  /** Every graded attempt (all periods, all modes). */
  facts: readonly Fact[]
  bookmarkedIds: ReadonlySet<string>
  categoryOf: (question: PracticeQuestion) => { key: string; label: string }
  now: number
  /** Questions per card. */
  size?: number
  weights?: Record<TunableKind, RecommendWeight>
}

const day = 86_400_000
export const levelUpPercent = 80

function shuffleStable<T extends { id: string }>(items: readonly T[], seed: number) {
  // Deterministic order per day so the page does not reshuffle on every render.
  const hash = (text: string) => [...text].reduce((value, char) => (value * 31 + char.charCodeAt(0) + seed) >>> 0, 7)
  return [...items].sort((left, right) => hash(left.id) - hash(right.id))
}

/**
 * Turns the study record into at most six "what to solve next" cards, most useful first.
 * Each card's questions are distinct from earlier cards' so "start all" does not repeat a question.
 */
export function recommend({ questions, facts, bookmarkedIds, categoryOf, now, size = 10, weights = defaultRecommendSettings.weights }: RecommendInput): Recommendation[] {
  const on = (kind: TunableKind) => weights[kind] > 0
  const latest = latestPerQuestion(facts)
  const latestById = new Map(latest.map((fact) => [fact.question.id, fact]))
  const seed = Math.floor(now / day)
  const used = new Set<string>()
  const cards: Recommendation[] = []
  const take = (list: readonly PracticeQuestion[]) => {
    const picked = list.filter(({ id }) => !used.has(id)).slice(0, size)
    picked.forEach(({ id }) => used.add(id))
    return picked
  }
  const unseen = (include: (question: PracticeQuestion) => boolean) =>
    shuffleStable(questions.filter((question) => include(question) && !latestById.has(question.id)), seed)
  const missedFirst = (include: (question: PracticeQuestion) => boolean) => {
    const missed = latest.filter((fact) => include(fact.question) && fact.points < fact.maxPoints)
      .sort((left, right) => left.points / left.maxPoints - right.points / right.maxPoints)
      .map(({ question }) => question)
    return [...missed, ...unseen(include)]
  }

  if (latest.length < minSolvedForVerdict) {
    const pool = unseen(() => true)
    // Spread the starter set across the NCSBN areas so the first analysis has something everywhere.
    const byNeed = new Map<ClientNeed, PracticeQuestion[]>()
    for (const question of pool) byNeed.set(question.clientNeed, [...(byNeed.get(question.clientNeed) ?? []), question])
    const mixed: PracticeQuestion[] = []
    for (let round = 0; mixed.length < size && round < size; round += 1) {
      for (const { id } of clientNeeds) {
        const next = byNeed.get(id)?.[round]
        if (next && mixed.length < size) mixed.push(next)
      }
    }
    const picked = take(mixed)
    if (picked.length) {
      cards.push({
        kind: 'starter', chip: '시작하기', title: `8개 출제 영역 고루 ${picked.length}문항`,
        reason: `아직 푼 문항이 ${latest.length}개라 강약을 판단하기 일러요. 영역별로 고루 풀면 분석이 바로 채워져요.`,
        questions: picked,
      })
    }
  }

  const missed = latest.filter((fact) => fact.points < fact.maxPoints).sort((left, right) => right.at - left.at)
  if (missed.length && on('missed')) {
    const picked = take(missed.map(({ question }) => question))
    if (picked.length) {
      cards.push({
        kind: 'missed', chip: '최근 오답', title: `틀린 문제 ${picked.length}문항 다시 풀기`,
        reason: `마지막 풀이에서 만점을 받지 못한 문항이 ${missed.length}개 있어요. 최근에 틀린 것부터 골랐어요.`,
        questions: picked,
      })
    }
  }

  const needOf = (question: PracticeQuestion) => ({ key: question.clientNeed, label: clientNeedLabels[question.clientNeed] })
  const areas = [
    ...groupStats(latest, questions, needOf).map((stat) => ({ stat, of: needOf, what: '출제 영역' })),
    ...groupStats(latest, questions, categoryOf).map((stat) => ({ stat, of: categoryOf, what: '분야' })),
  ].filter(({ stat }) => stat.verdict === 'weak').sort((left, right) => left.stat.percent - right.stat.percent)
  const weakest = areas[0]
  if (weakest && on('weak')) {
    const picked = take(missedFirst((question) => weakest.of(question).key === weakest.stat.key))
    if (picked.length) {
      cards.push({
        kind: 'weak', chip: '약한 영역', title: `${weakest.stat.label} 집중 ${picked.length}문항`,
        reason: `${weakest.what} 중 득점률이 가장 낮아요 (${weakest.stat.percent}%, ${weakest.stat.solved}문항). 틀린 문항과 안 푼 문항으로 채웠어요.`,
        questions: picked,
      })
    }
  }

  // Same spacing as 오늘 복습: 1, 3, 7, 14, 30 days by correct answers in a row.
  const streak = new Map<string, number>()
  for (const fact of [...facts].sort((left, right) => left.at - right.at)) {
    streak.set(fact.question.id, fact.points === fact.maxPoints ? (streak.get(fact.question.id) ?? 0) + 1 : 0)
  }
  const due = latest
    .filter((fact) => fact.points === fact.maxPoints && now - fact.at >= intervalForStreak(streak.get(fact.question.id) ?? 1) * day)
    .sort((left, right) => left.at - right.at)
  if (due.length && on('due')) {
    const picked = take(due.map(({ question }) => question))
    if (picked.length) {
      cards.push({
        kind: 'due', chip: '복습 시기', title: `잊기 전에 ${picked.length}문항 복습`,
        reason: `복습 간격(연속 정답 횟수에 따라 1·3·7·14·30일)이 지난 문항이 ${due.length}개예요. 오래된 것부터 다시 확인해요.`,
        questions: picked,
      })
    }
  }

  if (latest.length >= minSolvedForVerdict) {
    // The NCSBN area whose share of solved questions lags its exam weight the most.
    const solvedByNeed = new Map<ClientNeed, number>()
    for (const { question } of latest) solvedByNeed.set(question.clientNeed, (solvedByNeed.get(question.clientNeed) ?? 0) + 1)
    const totalWeight = clientNeeds.reduce((sum, { weight }) => sum + weight, 0)
    const gap = clientNeeds
      .map(({ id, label, weight }) => ({ id, label, share: (solvedByNeed.get(id) ?? 0) / latest.length, target: weight / totalWeight }))
      .filter(({ id }) => questions.some((question) => question.clientNeed === id && !latestById.has(question.id)))
      .sort((left, right) => (left.share - left.target) - (right.share - right.target))[0]
    if (gap && gap.share < gap.target && on('coverage')) {
      const picked = take(unseen((question) => question.clientNeed === gap.id))
      if (picked.length) {
        cards.push({
          kind: 'coverage', chip: '덜 푼 영역', title: `${gap.label} 새 문항 ${picked.length}개`,
          reason: `실제 시험 비중은 ${Math.round(gap.target * 100)}%인데 내가 푼 문항 중에는 ${Math.round(gap.share * 100)}%예요.`,
          questions: picked,
        })
      }
    }

    for (const level of on('level-up') ? [1, 2] as const : []) {
      const atLevel = latest.filter(({ question }) => question.difficulty === level)
      const rate = percent(atLevel.reduce((sum, { points }) => sum + points, 0), atLevel.reduce((sum, { maxPoints }) => sum + maxPoints, 0))
      const next = (level + 1) as 2 | 3
      const harder = unseen((question) => question.difficulty === next)
      if (atLevel.length >= minSolvedForVerdict && rate >= levelUpPercent && harder.length) {
        const picked = take(harder)
        if (picked.length) {
          cards.push({
            kind: 'level-up', chip: '난이도 올리기', title: `${difficultyLabels[next]} 문항 ${picked.length}개 도전`,
            reason: `${difficultyLabels[level]} 문항 득점률이 ${rate}%예요 (${atLevel.length}문항). 한 단계 어려운 문항으로 넘어가 볼 때예요.`,
            questions: picked,
          })
          break
        }
      }
    }
  }

  const bookmarked = questions.filter(({ id }) => bookmarkedIds.has(id))
    .filter(({ id }) => { const fact = latestById.get(id); return !fact || now - fact.at >= 3 * day })
  if (bookmarked.length && on('bookmarked')) {
    const picked = take(bookmarked)
    if (picked.length) {
      cards.push({
        kind: 'bookmarked', chip: '북마크', title: `북마크한 ${picked.length}문항`,
        reason: '직접 표시해 둔 문항 중 최근 3일 동안 풀지 않은 것이에요.',
        questions: picked,
      })
    }
  }

  if (!cards.length) {
    const picked = take(unseen(() => true))
    if (picked.length) {
      cards.push({ kind: 'coverage', chip: '새 문항', title: `안 푼 문항 ${picked.length}개`, reason: '지금은 특별히 약한 곳이 없어요. 아직 안 푼 문항으로 범위를 넓혀요.', questions: picked })
    }
  }
  // "First" (weight 2) cards move ahead of normal ones; the order within each weight stays as built.
  const weightOf = (card: Recommendation) => card.kind === 'starter' ? 3 : weights[card.kind]
  return cards.map((card, index) => ({ card, index }))
    .sort((left, right) => weightOf(right.card) - weightOf(left.card) || left.index - right.index)
    .map(({ card }) => card)
}

/** One mixed set from the top cards, alternating so every reason is represented. */
export function mixRecommendations(
  cards: readonly Recommendation[],
  size = 10,
  weights: Record<TunableKind, RecommendWeight> = defaultRecommendSettings.weights,
): PracticeQuestion[] {
  const mixed: PracticeQuestion[] = []
  const cursor = cards.map(() => 0)
  // Each round takes one question from every card, two from cards set to "first".
  while (mixed.length < size) {
    const before = mixed.length
    cards.forEach((card, index) => {
      const take = card.kind === 'starter' ? 1 : Math.max(1, weights[card.kind])
      for (let step = 0; step < take && mixed.length < size; step += 1) {
        const next = card.questions[cursor[index]]
        if (next) { mixed.push(next); cursor[index] += 1 }
      }
    })
    if (mixed.length === before) break
  }
  return mixed
}
