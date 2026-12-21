import type { Attempt, PracticeQuestion } from './models'

export const todayReviewLimit = 10
/**
 * Days until a fully correct question comes back, by how many times in a row it has been answered correctly
 * (1st correct → 1 day, 2nd → 3, 3rd → 7, then 14 and 30). A wrong answer resets the streak.
 */
export const reviewIntervals = [1, 3, 7, 14, 30] as const

export function intervalForStreak(streak: number) {
  return reviewIntervals[Math.min(Math.max(streak, 1), reviewIntervals.length) - 1]
}

export type TodayReviewReason =
  | { kind: 'incorrect' }
  | { kind: 'due'; dueDay: string; intervalDays?: number }
  | { kind: 'new' }

export interface TodayReviewItem {
  question: PracticeQuestion
  reason: TodayReviewReason
}

function localDay(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

type DatedAttempt = { attempt: Attempt; time: number }

function compareAttemptOrder(left: DatedAttempt, right: DatedAttempt): number {
  // Match the storage index's tie-break for legacy attempts with the same time.
  if (left.time !== right.time) return left.time > right.time ? 1 : -1
  if (left.attempt.sessionId !== right.attempt.sessionId) {
    return left.attempt.sessionId > right.attempt.sessionId ? 1 : -1
  }
  if (left.attempt.itemId !== right.attempt.itemId) {
    return left.attempt.itemId > right.attempt.itemId ? 1 : -1
  }
  return 0
}

export function buildTodayReview(
  questions: readonly PracticeQuestion[],
  attempts: readonly Attempt[],
  today: Date = new Date(),
  limit = todayReviewLimit,
): TodayReviewItem[] {
  if (!Number.isFinite(today.getTime()) || limit <= 0) return []

  const uniqueQuestions = new Map<string, PracticeQuestion>()
  for (const question of questions) {
    if (!uniqueQuestions.has(question.id)) uniqueQuestions.set(question.id, question)
  }

  const latest = new Map<string, DatedAttempt>()
  const history = new Map<string, DatedAttempt[]>()
  for (const attempt of attempts) {
    if (uniqueQuestions.get(attempt.questionId)?.revision !== attempt.questionRevision) continue

    const parsedTime = Date.parse(attempt.submittedAt)
    const entry = { attempt, time: Number.isFinite(parsedTime) ? parsedTime : -Infinity }
    history.set(attempt.questionId, [...(history.get(attempt.questionId) ?? []), entry])
    const previous = latest.get(attempt.questionId)
    if (!previous || compareAttemptOrder(entry, previous) > 0) {
      latest.set(attempt.questionId, entry)
    }
  }
  // Correct answers in a row, counted back from the latest attempt (only one when the caller passes latest attempts only).
  const streakOf = (questionId: string) => {
    const ordered = [...(history.get(questionId) ?? [])].sort(compareAttemptOrder)
    let streak = 0
    for (let index = ordered.length - 1; index >= 0 && ordered[index].attempt.outcome === 'correct'; index -= 1) streak += 1
    return streak
  }

  const todayKey = localDay(today)
  const incorrect: { question: PracticeQuestion; time: number }[] = []
  const due: { question: PracticeQuestion; dueDay: string; intervalDays: number }[] = []
  const unseen: TodayReviewItem[] = []
  for (const question of uniqueQuestions.values()) {
    const entry = latest.get(question.id)
    if (!entry) {
      unseen.push({ question, reason: { kind: 'new' } })
    } else if (entry.attempt.outcome === 'incorrect') {
      incorrect.push({ question, time: entry.time })
    } else if (Number.isFinite(entry.time)) {
      const intervalDays = intervalForStreak(streakOf(question.id))
      const nextDay = new Date(entry.time)
      if (!Number.isFinite(nextDay.setDate(nextDay.getDate() + intervalDays))) continue

      const dueDay = localDay(nextDay)
      if (dueDay <= todayKey) due.push({ question, dueDay, intervalDays })
    }
  }

  // Stable sort preserves bank order when questions share a timestamp or due day.
  incorrect.sort((a, b) => a.time === b.time ? 0 : a.time > b.time ? -1 : 1)
  due.sort((a, b) => a.dueDay === b.dueDay ? 0 : a.dueDay < b.dueDay ? -1 : 1)

  const ordered: TodayReviewItem[] = [
    ...incorrect.map<TodayReviewItem>(({ question }) => ({ question, reason: { kind: 'incorrect' } })),
    ...due.map<TodayReviewItem>(({ question, dueDay, intervalDays }) => ({
      question, reason: intervalDays > 1 ? { kind: 'due', dueDay, intervalDays } : { kind: 'due', dueDay },
    })),
    ...unseen,
  ]
  return ordered.slice(0, limit)
}

/**
 * How many correctly answered questions come due on each of the next `days` days (index 0 = today,
 * which also takes anything overdue). Wrong answers are always due and are not counted here.
 */
export function upcomingReviews(
  questions: readonly PracticeQuestion[],
  attempts: readonly Attempt[],
  today: Date = new Date(),
  days = 7,
): { day: string; count: number }[] {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const keys = Array.from({ length: days }, (_, index) => localDay(new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)))
  const counts = keys.map(() => 0)
  const last = new Date(start.getFullYear(), start.getMonth(), start.getDate() + days - 1, 23, 59)
  for (const { reason } of buildTodayReview(questions, attempts, last, Number.MAX_SAFE_INTEGER)) {
    if (reason.kind !== 'due') continue
    const index = reason.dueDay <= keys[0] ? 0 : keys.indexOf(reason.dueDay)
    if (index >= 0) counts[index] += 1
  }
  return keys.map((day, index) => ({ day, count: counts[index] }))
}
