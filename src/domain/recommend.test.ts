import { describe, expect, it } from 'vitest'
import { loadPublishedBank } from '../content/bank'
import { donutArcs } from '../features/charts'
import { toFacts } from './analytics'
import type { Attempt, PracticeQuestion } from './models'
import { defaultRecommendSettings, mixRecommendations, parseRecommendSettings, recommend } from './recommend'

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
      // Three correct in a row → 7-day spacing, so this bookmark is not due yet.
      ...[20, 12, 4].map((days) => attempt(singles[40], 1, now - days * day)),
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

  it('follows the user\'s weights: off hides a card, first moves it ahead and doubles it in the mix', () => {
    const missedOnes = singles.slice(0, 6)
    const dueOnes = singles.slice(10, 16)
    const attempts = [
      ...missedOnes.map((question) => attempt(question, 0, now - day)),
      ...dueOnes.map((question) => attempt(question, 1, now - 5 * day)),
    ]
    const facts = toFacts(questions, attempts, new Set())
    const weights = { ...defaultRecommendSettings.weights, missed: 0 as const, due: 2 as const }
    const cards = recommend({ questions, facts, bookmarkedIds: new Set(), categoryOf, now, size: 5, weights })
    expect(cards.map(({ kind }) => kind)).not.toContain('missed')
    expect(cards[0].kind).toBe('due')
    expect(cards[0].questions).toHaveLength(5)
    const mixed = mixRecommendations(cards, 6, weights)
    expect(mixed.slice(0, 2).every((question) => dueOnes.includes(question))).toBe(true)
    expect(parseRecommendSettings({ size: 7, weights: { due: 5, weak: 0 } })).toEqual({ size: 10, weights: { ...defaultRecommendSettings.weights, weak: 0 } })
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
