import { describe, expect, it } from 'vitest'
import { loadDemoBank } from '../content/bank'
import { advanceStudySession, createStudySession, excludeChangedItems, gradeCurrentItem, updateDraft } from './study'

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
