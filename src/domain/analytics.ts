import type { Attempt, PracticeQuestion } from './models'
import { attemptScore } from './study'

/** One graded attempt joined with its question, the unit every analytics view is built from. */
export interface Fact {
  question: PracticeQuestion
  attempt: Attempt
  points: number
  maxPoints: number
  mode: 'mock' | 'practice'
  at: number
}

export type FactMode = 'all' | 'mock' | 'practice'
export type Verdict = 'strong' | 'weak' | 'steady' | 'early'

export interface GroupStat {
  key: string
  label: string
  /** Distinct questions answered (latest attempt each). */
  solved: number
  /** Every attempt in the group, repeats included. */
  attempts: number
  earned: number
  max: number
  percent: number
  /** Questions in the bank for this group, to show what is left. */
  bankCount: number
  verdict: Verdict
}

/** Below this many distinct questions a group is "too early to tell". */
export const minSolvedForVerdict = 5
export const strongPercent = 75
export const weakPercent = 60
/** A group this many points under the overall rate also counts as weak. */
export const relativeGap = 15

export function percent(earned: number, max: number) {
  return max ? Math.round(earned / max * 100) : 0
}

/** Join attempts to the questions they were written for; attempts for unknown questions or revisions are dropped. */
export function toFacts(
  questions: readonly PracticeQuestion[],
  attempts: readonly Attempt[],
  mockSessionIds: ReadonlySet<string>,
): Fact[] {
  const byVersion = new Map(questions.map((question) => [`${question.id}@${question.revision}`, question]))
  const byId = new Map(questions.map((question) => [question.id, question]))
  return attempts.flatMap((attempt) => {
    // Attempts on an older revision still count for the same concept; stored points keep their score.
    const question = byVersion.get(`${attempt.questionId}@${attempt.questionRevision}`) ?? byId.get(attempt.questionId)
    if (!question) return []
    const { points, maxPoints } = attemptScore(attempt, question)
    return [{ question, attempt, points, maxPoints, mode: mockSessionIds.has(attempt.sessionId) ? 'mock' : 'practice', at: Date.parse(attempt.submittedAt) }]
  })
}

export function filterFacts(facts: readonly Fact[], { mode = 'all', since }: { mode?: FactMode; since?: number }) {
  return facts.filter((fact) => (mode === 'all' || fact.mode === mode) && (since === undefined || fact.at >= since))
}

/** The most recent attempt per question; later array position wins a tie. */
export function latestPerQuestion(facts: readonly Fact[]): Fact[] {
  const latest = new Map<string, Fact>()
  for (const fact of facts) {
    const current = latest.get(fact.question.id)
    if (!current || fact.at >= current.at) latest.set(fact.question.id, fact)
  }
  return [...latest.values()]
}

export interface Summary {
  solved: number
  attempts: number
  earned: number
  max: number
  percent: number
  fullyCorrect: number
  coverage: number
  activeDays: number
}

export function summarize(facts: readonly Fact[], bankSize: number, now: number, days = 7): Summary {
  const latest = latestPerQuestion(facts)
  const earned = latest.reduce((sum, { points }) => sum + points, 0)
  const max = latest.reduce((sum, { maxPoints }) => sum + maxPoints, 0)
  const since = now - days * 86_400_000
  const activeDays = new Set(facts.filter(({ at }) => at >= since).map(({ at }) => new Date(at).toDateString())).size
  return {
    solved: latest.length,
    attempts: facts.length,
    earned,
    max,
    percent: percent(earned, max),
    fullyCorrect: latest.filter(({ points, maxPoints }) => maxPoints > 0 && points === maxPoints).length,
    coverage: percent(latest.length, bankSize),
    activeDays,
  }
}

export function verdictFor(solved: number, rate: number, overall: number): Verdict {
  if (solved < minSolvedForVerdict) return 'early'
  if (rate >= strongPercent) return 'strong'
  if (rate < weakPercent || overall - rate >= relativeGap) return 'weak'
  return 'steady'
}

/** Per-group volume and score; the score uses each question's latest attempt so repeats do not inflate it. */
export function groupStats(
  facts: readonly Fact[],
  questions: readonly PracticeQuestion[],
  groupOf: (question: PracticeQuestion) => { key: string; label: string },
  order?: readonly string[],
): GroupStat[] {
  const groups = new Map<string, GroupStat>()
  const blank = (key: string, label: string): GroupStat => ({ key, label, solved: 0, attempts: 0, earned: 0, max: 0, percent: 0, bankCount: 0, verdict: 'early' })
  for (const question of questions) {
    const { key, label } = groupOf(question)
    const group = groups.get(key) ?? blank(key, label)
    groups.set(key, { ...group, bankCount: group.bankCount + 1 })
  }
  for (const fact of facts) {
    const { key, label } = groupOf(fact.question)
    const group = groups.get(key) ?? blank(key, label)
    groups.set(key, { ...group, attempts: group.attempts + 1 })
  }
  for (const fact of latestPerQuestion(facts)) {
    const { key } = groupOf(fact.question)
    const group = groups.get(key)!
    groups.set(key, { ...group, solved: group.solved + 1, earned: group.earned + fact.points, max: group.max + fact.maxPoints })
  }
  const latest = latestPerQuestion(facts)
  const overall = percent(latest.reduce((sum, { points }) => sum + points, 0), latest.reduce((sum, { maxPoints }) => sum + maxPoints, 0))
  const stats = [...groups.values()].map((group) => {
    const rate = percent(group.earned, group.max)
    return { ...group, percent: rate, verdict: verdictFor(group.solved, rate, overall) }
  })
  if (order) return stats.sort((left, right) => order.indexOf(left.key) - order.indexOf(right.key))
  return stats
}

/** Groups with a verdict, weakest first / strongest first. */
export function rankAreas(stats: readonly GroupStat[]) {
  const judged = stats.filter(({ verdict }) => verdict !== 'early')
  return {
    weak: judged.filter(({ verdict }) => verdict === 'weak').sort((left, right) => left.percent - right.percent || right.solved - left.solved),
    strong: judged.filter(({ verdict }) => verdict === 'strong').sort((left, right) => right.percent - left.percent || right.solved - left.solved),
  }
}

export interface WeekStat { start: number; attempts: number; percent: number; earned: number; max: number }

/** Attempts and score per calendar week (Monday start), oldest first, ending with the current week. */
export function weeklyTrend(facts: readonly Fact[], now: number, weeks = 8): WeekStat[] {
  const today = new Date(now)
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7))
  const starts = Array.from({ length: weeks }, (_, index) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 * (weeks - 1 - index)).getTime())
  return starts.map((start, index) => {
    const end = starts[index + 1] ?? Number.POSITIVE_INFINITY
    const inWeek = facts.filter(({ at }) => at >= start && at < end)
    const earned = inWeek.reduce((sum, { points }) => sum + points, 0)
    const max = inWeek.reduce((sum, { maxPoints }) => sum + maxPoints, 0)
    return { start, attempts: inWeek.length, earned, max, percent: percent(earned, max) }
  })
}
