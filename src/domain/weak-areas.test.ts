import { describe, expect, it } from 'vitest'
import { loadPublishedBank } from '../content/bank'
import type { Attempt, PracticeQuestion } from './models'
import { weakAreaQuestions, weakAreas } from './weak-areas'

function attempt(question: PracticeQuestion, outcome: Attempt['outcome']): Attempt {
  const max = question.kind === 'single_select' ? 1 : question.correctOptionIds.length
  return {
    sessionId: 's', itemId: question.id, questionId: question.id, questionRevision: question.revision,
    selectedOptionIds: [], outcome, submittedAt: '2026-12-19T00:00:00.000Z', scoringRuleVersion: 2,
    points: outcome === 'correct' ? max : 0, maxPoints: max,
  }
}

describe('weak areas', () => {
  const bank = loadPublishedBank()
  const pharm = bank.questions.filter(({ clientNeed }) => clientNeed === 'pharmacological').slice(0, 4)
  const safety = bank.questions.filter(({ clientNeed }) => clientNeed === 'safety').slice(0, 4)
  const attempts = [...pharm.map((question) => attempt(question, 'incorrect')), ...safety.map((question) => attempt(question, 'correct'))]

  it('ranks Client Needs areas weakest first and skips areas with too few attempts', () => {
    const areas = weakAreas(bank.questions, attempts)
    expect(areas.map(({ need, percent }) => [need, percent])).toEqual([['pharmacological', 0], ['safety', 100]])
    expect(weakAreas(bank.questions, attempts.slice(0, 2))).toEqual([])
  })

  it('puts missed questions first, then unseen ones', () => {
    const picked = weakAreaQuestions(bank.questions, ['pharmacological'], attempts, 6)
    expect(picked.slice(0, 4).map(({ id }) => id)).toEqual(pharm.map(({ id }) => id))
    expect(picked.every(({ clientNeed }) => clientNeed === 'pharmacological')).toBe(true)
    expect(picked).toHaveLength(6)
  })
})
