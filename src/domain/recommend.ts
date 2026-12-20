import { groupStats, latestPerQuestion, minSolvedForVerdict, percent } from './analytics'
import type { Fact } from './analytics'
import type { ClientNeed, PracticeQuestion } from './models'
import { clientNeedLabels, clientNeeds, difficultyLabels } from './question-labels'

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

export interface RecommendInput {
  questions: readonly PracticeQuestion[]
  /** Every graded attempt (all periods, all modes). */
  facts: readonly Fact[]
  bookmarkedIds: ReadonlySet<string>
  categoryOf: (question: PracticeQuestion) => { key: string; label: string }
  now: number
  /** Questions per card. */
  size?: number
}

const day = 86_400_000
/** A fully correct answer is worth seeing again after this long. */
export const dueAfterDays = 7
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
export function recommend({ questions, facts, bookmarkedIds, categoryOf, now, size = 10 }: RecommendInput): Recommendation[] {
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
  if (missed.length) {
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
  if (weakest) {
    const picked = take(missedFirst((question) => weakest.of(question).key === weakest.stat.key))
    if (picked.length) {
      cards.push({
        kind: 'weak', chip: '약한 영역', title: `${weakest.stat.label} 집중 ${picked.length}문항`,
        reason: `${weakest.what} 중 득점률이 가장 낮아요 (${weakest.stat.percent}%, ${weakest.stat.solved}문항). 틀린 문항과 안 푼 문항으로 채웠어요.`,
        questions: picked,
      })
    }
  }

  const due = latest
    .filter((fact) => fact.points === fact.maxPoints && now - fact.at >= dueAfterDays * day)
    .sort((left, right) => left.at - right.at)
  if (due.length) {
    const picked = take(due.map(({ question }) => question))
    if (picked.length) {
      cards.push({
        kind: 'due', chip: '복습 시기', title: `잊기 전에 ${picked.length}문항 복습`,
        reason: `맞힌 지 ${dueAfterDays}일이 넘은 문항이 ${due.length}개예요. 오래된 것부터 다시 확인해요.`,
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
    if (gap && gap.share < gap.target) {
      const picked = take(unseen((question) => question.clientNeed === gap.id))
      if (picked.length) {
        cards.push({
          kind: 'coverage', chip: '덜 푼 영역', title: `${gap.label} 새 문항 ${picked.length}개`,
          reason: `실제 시험 비중은 ${Math.round(gap.target * 100)}%인데 내가 푼 문항 중에는 ${Math.round(gap.share * 100)}%예요.`,
          questions: picked,
        })
      }
    }

    for (const level of [1, 2] as const) {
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
  if (bookmarked.length) {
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
  return cards
}

/** One mixed set from the top cards, alternating so every reason is represented. */
export function mixRecommendations(cards: readonly Recommendation[], size = 10): PracticeQuestion[] {
  const mixed: PracticeQuestion[] = []
  for (let index = 0; mixed.length < size; index += 1) {
    const round = cards.map(({ questions }) => questions[index]).filter((question): question is PracticeQuestion => !!question)
    if (!round.length) break
    mixed.push(...round.slice(0, size - mixed.length))
  }
  return mixed
}
