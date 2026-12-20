import type { Attempt, ClientNeed, PracticeQuestion } from './models'
import { clientNeedLabels } from './question-labels'
import { attemptScore } from './study'

export interface AreaScore { need: ClientNeed; label: string; earned: number; max: number; count: number; percent: number }

/** Client Needs areas ranked weakest first from the given attempts (latest attempt per question is enough). */
export function weakAreas(
  questions: readonly PracticeQuestion[],
  attempts: readonly Attempt[],
  minAttempts = 3,
): AreaScore[] {
  const byQuestion = new Map(questions.map((question) => [`${question.id}@${question.revision}`, question]))
  const areas = new Map<ClientNeed, AreaScore>()
  for (const attempt of attempts) {
    const question = byQuestion.get(`${attempt.questionId}@${attempt.questionRevision}`)
    if (!question) continue
    const { points, maxPoints } = attemptScore(attempt, question)
    const area = areas.get(question.clientNeed) ?? { need: question.clientNeed, label: clientNeedLabels[question.clientNeed], earned: 0, max: 0, count: 0, percent: 0 }
    areas.set(question.clientNeed, { ...area, earned: area.earned + points, max: area.max + maxPoints, count: area.count + 1 })
  }
  return [...areas.values()]
    .map((area) => ({ ...area, percent: area.max ? Math.round(area.earned / area.max * 100) : 0 }))
    .filter(({ count }) => count >= minAttempts)
    .sort((left, right) => left.percent - right.percent || right.count - left.count)
}

/** Practice set for weak areas: questions missed last time first, then unseen ones, then the rest. */
export function weakAreaQuestions(
  questions: readonly PracticeQuestion[],
  needs: readonly ClientNeed[],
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
    .filter(({ clientNeed }) => needs.includes(clientNeed))
    .map((question, index) => ({ question, index }))
    .sort((left, right) => rank(left.question) - rank(right.question) || left.index - right.index)
    .slice(0, limit)
    .map(({ question }) => question)
}
