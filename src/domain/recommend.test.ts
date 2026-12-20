import { describe, expect, it } from 'vitest'
import { loadPublishedBank } from '../content/bank'
import { donutArcs } from '../features/charts'
import { toFacts } from './analytics'
import type { Attempt, PracticeQuestion } from './models'
import { mixRecommendations, recommend } from './recommend'

const day = 86_400_000
const now = Date.parse('2026-12-20T12:00:00.000Z')

function attempt(question: PracticeQuestion, points: number, at: number): Attempt {
  const max = question.kind === 'single_select' ? 1 : question.correctOptionIds.length
  return {
    sessionId: 'practice-1', itemId: `item-${question.id}-${at}`, questionId: question.id, questionRevision: question.revision,
    selectedOptionIds: [], outcome: points === max ? 'correct' : 'incorrect', submittedAt: new Date(at).toISOString(),
    scoringRuleVersion: 2, points, maxPoints: max,
  }
}

describe('recommendations', () => {
  const bank = loadPublishedBank()
  const questions = bank.questions
  const categoryOf = (question: PracticeQuestion) => ({ key: question.topicIds[0]?.split('-')[0] ?? 'x', label: 'x' })
  const singles = questions.filter(({ kind, difficulty }) => kind === 'single_select' && difficulty === 1)

  it('starts a new user with a set spread over the NCSBN areas', () => {
    const [card] = recommend({ questions, facts: [], bookmarkedIds: new Set(), categoryOf, now })
    expect(card.kind).toBe('starter')
    expect(card.questions).toHaveLength(10)
    expect(new Set(card.questions.map(({ clientNeed }) => clientNeed)).size).toBe(8)
  })

  it('puts recent misses first, then the weakest area, due reviews and level-up, without repeating questions', () => {
    const safety = questions.filter(({ clientNeed }) => clientNeed === 'safety').slice(0, 6)
    const easy = singles.filter(({ clientNeed }) => clientNeed !== 'safety').slice(0, 8)
    const attempts = [
      ...safety.map((question, index) => attempt(question, index < 1 ? (question.kind === 'single_select' ? 1 : question.correctOptionIds.length) : 0, now - day)),
      ...easy.map((question) => attempt(question, 1, now - 10 * day)),
      attempt(singles[40], 1, now - 4 * day),
    ]
    const facts = toFacts(questions, attempts, new Set())
    const cards = recommend({ questions, facts, bookmarkedIds: new Set([singles[40].id]), categoryOf, now })
    const kinds = cards.map(({ kind }) => kind)
    expect(kinds[0]).toBe('missed')
    expect(cards[0].questions).toHaveLength(5)
    expect(kinds).toContain('weak')
    expect(kinds).toContain('due')
    expect(kinds).toContain('level-up')
    expect(kinds).toContain('bookmarked')
    const ids = cards.flatMap(({ questions: list }) => list.map(({ id }) => id))
    expect(new Set(ids).size).toBe(ids.length)
    const weak = cards.find(({ kind }) => kind === 'weak')!
    expect(weak.reason).toContain('%')
    const mixed = mixRecommendations(cards, 10)
    expect(mixed).toHaveLength(10)
    expect(new Set(mixed.map(({ id }) => id)).size).toBe(10)
  })

  it('lays donut slices end to end and drops empty ones', () => {
    const arcs = donutArcs([
      { key: 'a', label: 'a', value: 1, color: '#000' },
      { key: 'b', label: 'b', value: 0, color: '#000' },
      { key: 'c', label: 'c', value: 3, color: '#000' },
    ])
    expect(arcs.map(({ slice }) => slice.key)).toEqual(['a', 'c'])
    expect(arcs[1]).toMatchObject({ start: .25, length: .75 })
  })
})
