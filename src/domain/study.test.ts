import { describe, expect, it } from 'vitest'
import { loadDemoBank } from '../content/bank'
import { advanceStudySession, attemptScore, createStudySession, excludeChangedItems, gradeCurrentItem, scoreSelection, updateDraft } from './study'

const { bankVersion, questions } = loadDemoBank()
const question = questions[1]

describe('session grading', () => {
  it.each([
    [['four', 'two'], 'correct'],
    [['two'], 'incorrect'],
    [['two', 'three', 'four'], 'incorrect'],
  ] as const)('scores selection %j by exact option-ID match', (optionIds, outcome) => {
    const initial = createStudySession(bankVersion, [question])
    const draft = updateDraft(initial, initial.items[0], [...optionIds])
    const saved = gradeCurrentItem(draft, draft.items[0], question)

    expect(saved.attempt.outcome).toBe(outcome)
    expect(saved.attempt.questionRevision).toBe(question.revision)
    expect(saved.session.items[0].state).toBe('graded')
    expect(advanceStudySession(saved.session).status).toBe('completed')
  })

  it('does not grade empty answers or advance a pending question', () => {
    const session = createStudySession(bankVersion, [question])
    expect(() => gradeCurrentItem(session, session.items[0], question)).toThrow(/답을 선택/)
    expect(() => advanceStudySession(session)).toThrow(/답을 제출/)
  })
})

describe('bank revision changes', () => {
  it('preserves graded items and excludes a revised pending item before resuming', () => {
    const { id, revision } = questions[1]
    const initial = createStudySession(bankVersion, questions)
    const draft = updateDraft(initial, initial.items[0], ['triangle'])
    const { session, attempt } = gradeCurrentItem(draft, draft.items[0], questions[0])
    const next = advanceStudySession(session)
    const recovered = excludeChangedItems(next, [questions[0], { ...questions[1], revision: revision + 1 }])

    expect(recovered.status).toBe('completed')
    expect(recovered.items.map(({ state }) => state)).toEqual(['graded', 'unavailable'])
    expect(recovered.items[1]).toMatchObject({ questionId: id, questionRevision: revision })
    expect(attempt.outcome).toBe('correct')
  })

  it('keeps the order of questions that can still be answered', () => {
    const initial = createStudySession(bankVersion, questions)
    const recovered = excludeChangedItems(initial, [questions[1]])

    expect(recovered.status).toBe('active')
    expect(recovered.currentItemId).toBe(questions[1].id)
    expect(recovered.items.map(({ state }) => state)).toEqual(['unavailable', 'pending'])
  })
})

describe('+/- partial scoring', () => {
  it.each([
    [['two', 'four'], 2],
    [['two'], 1],
    [['two', 'three'], 0],
    [['three'], 0],
    [['two', 'three', 'four'], 1],
  ] as const)('scores %j as %i of 2', (ids, points) => {
    expect(scoreSelection(question, ids)).toMatchObject({ points, maxPoints: 2 })
  })

  it('stores points on new attempts and recomputes older records', () => {
    const initial = createStudySession(bankVersion, [question])
    const draft = updateDraft(initial, initial.items[0], ['two'])
    const { attempt } = gradeCurrentItem(draft, draft.items[0], question)
    expect(attempt).toMatchObject({ outcome: 'incorrect', points: 1, maxPoints: 2, scoringRuleVersion: 2 })
    const legacy = { ...attempt, scoringRuleVersion: 1 as const, points: undefined, maxPoints: undefined }
    expect(attemptScore(legacy, question)).toEqual({ points: 1, maxPoints: 2 })
    expect(attemptScore(legacy)).toEqual({ points: 0, maxPoints: 1 })
  })
})
