import { describe, expect, it } from 'vitest'
import { loadPublishedBank } from '../content/bank'
import { filterFacts, groupStats, latestPerQuestion, rankAreas, summarize, toFacts, verdictFor, weeklyTrend } from './analytics'
import type { Attempt, PracticeQuestion } from './models'

const day = 86_400_000
const now = Date.parse('2026-12-19T12:00:00.000Z')

function attempt(question: PracticeQuestion, points: number, at: number, sessionId = 'practice-1'): Attempt {
  const max = question.kind === 'single_select' ? 1 : question.correctOptionIds.length
  return {
    sessionId, itemId: `${sessionId}-${question.id}`, questionId: question.id, questionRevision: question.revision,
    selectedOptionIds: [], outcome: points === max ? 'correct' : 'incorrect', submittedAt: new Date(at).toISOString(),
    scoringRuleVersion: 2, points, maxPoints: max,
  }
}

describe('study analytics', () => {
  const bank = loadPublishedBank()
  const singles = bank.questions.filter(({ kind }) => kind === 'single_select')
  const pharm = singles.filter(({ clientNeed }) => clientNeed === 'pharmacological').slice(0, 6)
  const safety = singles.filter(({ clientNeed }) => clientNeed === 'safety').slice(0, 6)
  const attempts = [
    // Pharm: first wrong, then right on retry → the latest attempt counts.
    ...pharm.map((question) => attempt(question, 0, now - 3 * day)),
    ...pharm.map((question) => attempt(question, 1, now - day)),
    ...safety.map((question, index) => attempt(question, index < 2 ? 1 : 0, now - 20 * day, 'mock-1')),
    attempt(bank.questions.find(({ clientNeed }) => clientNeed === 'management')!, 1, now - day),
  ]
  const facts = toFacts(bank.questions, attempts, new Set(['mock-1']))

  it('scores each question once by its latest attempt and keeps repeats as volume', () => {
    expect(latestPerQuestion(facts)).toHaveLength(13)
    const summary = summarize(facts, bank.questions.length, now)
    expect(summary).toMatchObject({ solved: 13, attempts: 19, fullyCorrect: 9, earned: 9, max: 13, percent: 69, activeDays: 2 })
  })

  it('splits by Client Needs area with verdicts and a minimum sample', () => {
    const stats = groupStats(facts, bank.questions, ({ clientNeed }) => ({ key: clientNeed, label: clientNeed }))
    const pick = (key: string) => stats.find((stat) => stat.key === key)!
    expect(pick('pharmacological')).toMatchObject({ solved: 6, attempts: 12, percent: 100, verdict: 'strong' })
    expect(pick('safety')).toMatchObject({ solved: 6, attempts: 6, percent: 33, verdict: 'weak' })
    expect(pick('management')).toMatchObject({ solved: 1, verdict: 'early' })
    expect(pick('basic-care')).toMatchObject({ solved: 0, bankCount: expect.any(Number) as number })
    const { weak, strong } = rankAreas(stats)
    expect(weak.map(({ key }) => key)).toEqual(['safety'])
    expect(strong.map(({ key }) => key)).toEqual(['pharmacological'])
  })

  it('filters by mode and period and builds a weekly trend', () => {
    expect(filterFacts(facts, { mode: 'mock' })).toHaveLength(6)
    expect(filterFacts(facts, { mode: 'practice', since: now - 7 * day })).toHaveLength(13)
    const trend = weeklyTrend(facts, now)
    expect(trend).toHaveLength(8)
    expect(trend.reduce((sum, { attempts: count }) => sum + count, 0)).toBe(19)
    expect(trend.at(-1)!.attempts + trend.at(-2)!.attempts).toBe(13)
  })

  it('judges relative weakness against the overall rate', () => {
    expect(verdictFor(4, 10, 80)).toBe('early')
    expect(verdictFor(8, 64, 82)).toBe('weak')
    expect(verdictFor(8, 70, 72)).toBe('steady')
  })

  it('keeps attempts on an older revision of a question', () => {
    const [question] = pharm
    const old = { ...attempt(question, 1, now), questionRevision: question.revision - 1 }
    expect(toFacts(bank.questions, [old], new Set())).toHaveLength(1)
  })
})
