import { describe, expect, it } from 'vitest'
import type { Attempt, PracticeQuestion } from './models'
import { buildTodayReview, intervalForStreak, todayReviewLimit, upcomingReviews } from './today-review'

function question(id: string, revision = 1): PracticeQuestion {
  return {
    id,
    revision,
    topicIds: [],
    lang: 'ko',
    origin: 'generated',
    difficulty: 1,
    clientNeed: 'management',
    kind: 'single_select',
    stem: id,
    options: [{ id: 'yes', text: 'Yes' }, { id: 'no', text: 'No' }],
    correctOptionId: 'yes',
    explanation: 'Synthetic review fixture',
  }
}

function attempt(
  target: PracticeQuestion,
  outcome: Attempt['outcome'],
  submittedAt: Date,
  sessionId = 'study-session',
): Attempt {
  return {
    sessionId,
    itemId: target.id,
    questionId: target.id,
    questionRevision: target.revision,
    selectedOptionIds: [outcome === 'correct' ? 'yes' : 'no'],
    outcome,
    submittedAt: submittedAt.toISOString(),
    scoringRuleVersion: 1,
  }
}

describe('today’s review recommendations', () => {
  it('prioritizes unresolved wrongs, then overdue questions, then new questions', () => {
    const [unseen, oldWrong, dueSecond, wrongFirst, dueFirst, wrongSecond, dueThird] = [
      'unseen', 'old-wrong', 'due-second', 'wrong-first', 'due-first', 'wrong-second', 'due-third',
    ].map((id) => question(id))
    const recent = new Date(2026, 11, 9, 18)
    const sameDueDay = new Date(2026, 11, 8, 11)
    const recommendations = buildTodayReview(
      [unseen, oldWrong, dueSecond, wrongFirst, dueFirst, wrongSecond, dueThird],
      [
        attempt(oldWrong, 'incorrect', new Date(2026, 5, 30)),
        attempt(wrongSecond, 'incorrect', recent),
        attempt(dueThird, 'correct', sameDueDay),
        attempt(dueFirst, 'correct', new Date(2026, 11, 4)),
        attempt(wrongFirst, 'incorrect', recent),
        attempt(dueSecond, 'correct', sameDueDay),
      ],
      new Date(2026, 11, 10),
    )

    expect(recommendations.map(({ question, reason }) => [question.id, reason])).toEqual([
      ['wrong-first', { kind: 'incorrect' }],
      ['wrong-second', { kind: 'incorrect' }],
      ['old-wrong', { kind: 'incorrect' }],
      ['due-first', { kind: 'due', dueDay: '2026-12-05' }],
      ['due-second', { kind: 'due', dueDay: '2026-12-09' }],
      ['due-third', { kind: 'due', dueDay: '2026-12-09' }],
      ['unseen', { kind: 'new' }],
    ])
  })

  it('uses the latest attempt of the current revision and never pads with a not-yet-due correct', () => {
    const answered = question('answered')
    const revised = question('revised', 2)
    const today = new Date(2026, 11, 10, 23)
    const olderWrong = attempt(answered, 'incorrect', new Date(2026, 11, 9, 8))
    const latestCorrect = attempt(answered, 'correct', new Date(2026, 11, 10, 13))
    const obsoleteWrong = attempt(question(revised.id), 'incorrect', today)

    expect(buildTodayReview([answered, revised], [obsoleteWrong, latestCorrect, olderWrong], today))
      .toEqual([{ question: revised, reason: { kind: 'new' } }])
    expect(buildTodayReview([answered], [olderWrong, latestCorrect], new Date(2026, 11, 11)))
      .toEqual([{ question: answered, reason: { kind: 'due', dueDay: '2026-12-11' } }])
  })

  it.each([
    [new Date(2026, 2, 7, 23, 30), new Date(2026, 2, 8), '2026-03-08'],
    [new Date(2026, 10, 1, 0, 30), new Date(2026, 10, 2), '2026-11-02'],
    [new Date(2026, 11, 31, 23, 30), new Date(2027, 0, 1), '2027-01-01'],
  ])('schedules on the next local calendar day after %s', (submittedAt, dayAfter, dueDay) => {
    const answered = question('one')
    const record = attempt(answered, 'correct', submittedAt)

    expect(buildTodayReview([answered], [record], submittedAt)).toEqual([])
    expect(buildTodayReview([answered], [record], dayAfter))
      .toEqual([{ question: answered, reason: { kind: 'due', dueDay } }])
  })

  it('spaces correct answers in a row 1, 3, 7, 14 and 30 days apart and resets after a miss', () => {
    const target = question('spaced')
    const correctOn = (...days: number[]) => days.map((day) => attempt(target, 'correct', new Date(2026, 11, day, 9)))
    // Three correct in a row, last on Dec 10 → next review Dec 17.
    const three = correctOn(1, 3, 10)
    expect(buildTodayReview([target], three, new Date(2026, 11, 16, 12))).toEqual([])
    expect(buildTodayReview([target], three, new Date(2026, 11, 17, 8)))
      .toEqual([{ question: target, reason: { kind: 'due', dueDay: '2026-12-17', intervalDays: 7 } }])
    // A miss in between resets the streak to one → next day.
    const reset = [...correctOn(1, 3), attempt(target, 'incorrect', new Date(2026, 11, 5, 9)), ...correctOn(10)]
    expect(buildTodayReview([target], reset, new Date(2026, 11, 11, 8)))
      .toEqual([{ question: target, reason: { kind: 'due', dueDay: '2026-12-11' } }])
    expect(intervalForStreak(0)).toBe(1)
    expect(intervalForStreak(9)).toBe(30)
  })

  it('uses a deterministic winning record for legacy timestamps that tie', () => {
    const target = question('one')
    const today = new Date(2026, 11, 10, 19)
    const winningCorrect = attempt(target, 'correct', today, 'session-z')
    const losingWrong = attempt(target, 'incorrect', today, 'session-a')

    expect(buildTodayReview([target], [winningCorrect, losingWrong], today)).toEqual([])
    expect(buildTodayReview([target], [losingWrong, winningCorrect], today)).toEqual([])
  })

  it('deduplicates the bank and caps recommendations without changing candidate order', () => {
    const questions = Array.from({ length: todayReviewLimit + 2 }, (_, index) => question(`item-${index}`))
    const withDuplicates = [questions[0], ...questions]
    const today = new Date(2026, 11, 10)

    expect(buildTodayReview(withDuplicates, [], today).map(({ question }) => question))
      .toEqual(questions.slice(0, todayReviewLimit))
    expect(buildTodayReview(withDuplicates, [], today, 1)).toHaveLength(1)
    expect(buildTodayReview(withDuplicates, [], today, 0)).toEqual([])
  })

  it('avoids invalid due dates without dropping a known unresolved wrong', () => {
    const undatedCorrect = question('undated-correct')
    const undatedWrong = question('undated-wrong')
    const today = new Date(2026, 11, 10)
    const attempts: Attempt[] = [
      { ...attempt(undatedCorrect, 'correct', today), submittedAt: '' },
      { ...attempt(undatedWrong, 'incorrect', today), submittedAt: 'invalid' },
    ]

    expect(buildTodayReview([undatedCorrect, undatedWrong], attempts, today))
      .toEqual([{ question: undatedWrong, reason: { kind: 'incorrect' } }])
    expect(buildTodayReview([undatedWrong], attempts, new Date(NaN))).toEqual([])
  })
})

describe('upcoming review forecast', () => {
  it('counts correct answers by the day they come back, overdue ones today', () => {
    const today = new Date(2030, 0, 10, 9)
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => question(id))
    const forecast = upcomingReviews([a, b, c, d], [
      attempt(a, 'correct', new Date(2030, 0, 9, 12)), // 1 day → due today
      attempt(b, 'correct', new Date(2030, 0, 5, 12)), // overdue → today
      attempt(c, 'correct', new Date(2030, 0, 10, 8)), // tomorrow
      attempt(d, 'incorrect', new Date(2030, 0, 10, 8)), // wrong answers are not forecast
    ], today)
    expect(forecast).toHaveLength(7)
    expect(forecast[0]).toEqual({ day: '2030-01-10', count: 2 })
    expect(forecast[1]).toEqual({ day: '2030-01-11', count: 1 })
    expect(forecast.slice(2).every(({ count }) => count === 0)).toBe(true)
  })
})
