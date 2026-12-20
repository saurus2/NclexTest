import type { Attempt, ClientNeed, PracticeQuestion } from './models'
import { clientNeedLabels } from './question-labels'
import { groupStats, latestPerQuestion, toFacts } from './analytics'

export interface AreaScore { need: ClientNeed; label: string; earned: number; max: number; count: number; percent: number }

/** Client Needs areas ranked weakest first; each question counts once (its latest attempt). */
export function weakAreas(
  questions: readonly PracticeQuestion[],
  attempts: readonly Attempt[],
  minQuestions = 3,
): AreaScore[] {
  const stats = groupStats(latestPerQuestion(toFacts(questions, attempts, new Set())), questions, ({ clientNeed }) => ({ key: clientNeed, label: clientNeedLabels[clientNeed] }))
  return stats
    .filter(({ solved }) => solved >= minQuestions)
    .map(({ key, label, earned, max, solved, percent }) => ({ need: key as ClientNeed, label, earned, max, count: solved, percent }))
    .sort((left, right) => left.percent - right.percent || right.count - left.count)
}

/** Practice set for any slice of the bank: questions missed last time first, then unseen ones, then the rest. */
export function practiceFor(
  questions: readonly PracticeQuestion[],
  include: (question: PracticeQuestion) => boolean,
  latestAttempts: readonly Attempt[],
  limit: number,
): PracticeQuestion[] {
  const latest = new Map(latestAttempts.map((attempt) => [attempt.questionId, attempt]))
  const rank = (question: PracticeQuestion) => {
    const attempt = latest.get(question.id)
    if (attempt?.outcome === 'incorrect') return 0
    return attempt ? 2 : 1
  }
  return questions
    .filter(include)
    .map((question, index) => ({ question, index }))
    .sort((left, right) => rank(left.question) - rank(right.question) || left.index - right.index)
    .slice(0, limit)
    .map(({ question }) => question)
}

/** Practice set for weak Client Needs areas. */
export function weakAreaQuestions(
  questions: readonly PracticeQuestion[],
  needs: readonly ClientNeed[],
  latestAttempts: readonly Attempt[],
  limit: number,
): PracticeQuestion[] {
  return practiceFor(questions, ({ clientNeed }) => needs.includes(clientNeed), latestAttempts, limit)
}
