import type { Attempt, PracticeQuestion } from './models'

export const todayReviewLimit = 10

export type TodayReviewReason =
  | { kind: 'incorrect' }
  | { kind: 'due'; dueDay: string }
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
  for (const attempt of attempts) {
    if (uniqueQuestions.get(attempt.questionId)?.revision !== attempt.questionRevision) continue

    const parsedTime = Date.parse(attempt.submittedAt)
    const entry = { attempt, time: Number.isFinite(parsedTime) ? parsedTime : -Infinity }
    const previous = latest.get(attempt.questionId)
    if (!previous || compareAttemptOrder(entry, previous) > 0) {
      latest.set(attempt.questionId, entry)
    }
  }

  const todayKey = localDay(today)
  const incorrect: { question: PracticeQuestion; time: number }[] = []
  const due: { question: PracticeQuestion; dueDay: string }[] = []
  const unseen: TodayReviewItem[] = []
  for (const question of uniqueQuestions.values()) {
    const entry = latest.get(question.id)
    if (!entry) {
      unseen.push({ question, reason: { kind: 'new' } })
    } else if (entry.attempt.outcome === 'incorrect') {
      incorrect.push({ question, time: entry.time })
    } else if (Number.isFinite(entry.time)) {
      const nextDay = new Date(entry.time)
      if (!Number.isFinite(nextDay.setDate(nextDay.getDate() + 1))) continue

      const dueDay = localDay(nextDay)
      if (dueDay <= todayKey) due.push({ question, dueDay })
    }
  }

  // Stable sort preserves bank order when questions share a timestamp or due day.
  incorrect.sort((a, b) => a.time === b.time ? 0 : a.time > b.time ? -1 : 1)
  due.sort((a, b) => a.dueDay === b.dueDay ? 0 : a.dueDay < b.dueDay ? -1 : 1)

  const ordered: TodayReviewItem[] = [
    ...incorrect.map<TodayReviewItem>(({ question }) => ({ question, reason: { kind: 'incorrect' } })),
    ...due.map<TodayReviewItem>(({ question, dueDay }) => ({ question, reason: { kind: 'due', dueDay } })),
    ...unseen,
  ]
  return ordered.slice(0, limit)
}
