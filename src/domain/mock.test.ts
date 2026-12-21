import { describe, expect, it } from 'vitest'
import { loadPublishedBank } from '../content/bank'
import type { StudySession } from './models'
import { allocate, buildMockQuestions, expireMockSession, formatClock, goToItem, gradeMockAnswers, readiness, remainingMs, reviewCounts, steadyClock, toggleFlag } from './mock'
import { clientNeeds } from './question-labels'
import { updateDraft } from './study'
import { groupByExamDate } from './past-exams'
import { createStudySession } from './study'

function seeded(seed = 7) {
  let value = seed
  return () => {
    value = (value * 16807) % 2147483647
    return (value - 1) / 2147483646
  }
}

describe('mock exam', () => {
  const bank = loadPublishedBank()

  it('allocates by weight, caps each share and passes leftovers on', () => {
    const shares = allocate(10, [{ key: 'a', weight: 3, cap: 30 }, { key: 'b', weight: 1, cap: 10 }, { key: 'c', weight: 1, cap: 2 }])
    expect([...shares.values()].reduce((sum, value) => sum + value, 0)).toBe(10)
    expect(shares.get('a')).toBeGreaterThan(shares.get('b') ?? 0)
    expect(allocate(50, [{ key: 'a', weight: 9, cap: 3 }, { key: 'b', weight: 1, cap: 4 }])).toEqual(new Map([['a', 3], ['b', 4]]))
    expect(allocate(3, [{ key: 'a', weight: 1, cap: 5 }, { key: 'b', weight: 1, cap: 5 }, { key: 'c', weight: 1, cap: 5 }])).toEqual(new Map([['a', 1], ['b', 1], ['c', 1]]))
  })

  it('weights a full mock by the NCSBN test plan and mixes difficulty, unseen first', () => {
    const picked = buildMockQuestions(bank.questions, 85, { random: seeded() })
    expect(picked).toHaveLength(85)
    expect(new Set(picked.map(({ id }) => id)).size).toBe(85)
    for (const { id, weight } of clientNeeds) {
      const share = picked.filter(({ clientNeed }) => clientNeed === id).length
      expect(Math.abs(share - 85 * weight / 100)).toBeLessThanOrEqual(1)
    }
    const hard = picked.filter(({ difficulty }) => difficulty === 3).length
    expect(hard).toBeGreaterThanOrEqual(15)
    expect(picked.filter(({ difficulty }) => difficulty === 2).length).toBeGreaterThan(hard)

    const seen = new Set(bank.questions.slice(0, 200).map(({ id }) => id))
    const fresh = buildMockQuestions(bank.questions, 25, { seen, random: seeded(3) })
    expect(fresh.filter(({ id }) => seen.has(id)).length).toBeLessThan(fresh.length)
    expect(buildMockQuestions(bank.questions, 999, { random: seeded() })).toHaveLength(bank.questions.length)
  })

  it('lets review mode move, flag and grade every drafted answer at the end', () => {
    const [single, multiple] = [bank.questions.find(({ kind }) => kind === 'single_select')!, bank.questions.find(({ kind }) => kind === 'multiple_select')!]
    const third = bank.questions.find(({ id }) => id !== single.id && id !== multiple.id)!
    let session: StudySession = { ...createStudySession('v', [single, multiple, third]), mode: 'mock' }
    session = updateDraft(session, session.items[0], [single.kind === 'single_select' ? single.correctOptionId : ''])
    session = goToItem(session, session.items[1].id)
    const correct = multiple.kind === 'multiple_select' ? multiple.correctOptionIds : []
    session = updateDraft(session, session.items[1], [correct[0]])
    session = toggleFlag(session, session.items[1].id)
    expect(reviewCounts(session)).toEqual({ total: 3, answered: 2, flagged: 1 })
    const { session: done, attempts } = gradeMockAnswers(session, bank.questions, 'end')
    expect(done.status).toBe('completed')
    expect(done.items.map(({ state }) => state)).toEqual(['graded', 'graded', 'skipped'])
    expect(attempts.map(({ outcome, points }) => [outcome, points])).toEqual([['correct', 1], ['incorrect', 1]])
  })

  it('times out unanswered items and rates readiness on self-set bands', () => {
    const settings = { format: 'mini' as const, durationMinutes: 35, startedAt: '2026-12-19T00:00:00.000Z' }
    expect(remainingMs(settings, Date.parse('2026-12-19T00:34:00.000Z'))).toBe(60_000)
    expect(remainingMs(settings, Date.parse('2026-12-19T01:00:00.000Z'))).toBe(0)
    expect(formatClock(65_000)).toBe('01:05')
    expect(formatClock(3_725_000)).toBe('1:02:05')
    const session: StudySession = { ...createStudySession('v', bank.questions.slice(0, 3)), mode: 'mock', mock: settings }
    const expired = expireMockSession(session, 'end')
    expect(expired).toMatchObject({ status: 'completed', endedAt: 'end' })
    expect(expired.items.every(({ state }) => state === 'skipped')).toBe(true)
    expect([readiness(80).label, readiness(70).label, readiness(40).label]).toEqual(['준비됨', '거의 준비됨', '더 연습 필요'])
  })
})

describe('past exam grouping', () => {
  it('groups recalled topics by newest exam date with undated last', () => {
    const topic = (id: string, ...dates: (string | null)[]) => ({
      id, title: id, englishTitle: id, categoryId: 'c', summary: '', occurrences: dates.map((date) => ({ raw: '', date })),
    })
    const months = groupByExamDate([topic('가', '2026-09-15', '2026-08-01'), topic('나', '2026-09-15'), topic('다', null)])
    expect(months.map(({ month }) => month)).toEqual(['2026-09', '2026-08', null])
    expect(months[0].dates[0].topics.map(({ id }) => id)).toEqual(['가', '나'])
    expect(months[2].topicCount).toBe(1)
  })
})

describe('steady mock clock', () => {
  it('keeps counting when the device clock jumps and never goes back after a reload', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value) } }
    let perf = 0
    const start = '2026-12-20T00:00:00.000Z'
    const t0 = Date.parse(start)
    const clock = steadyClock(start, storage, t0 + 60_000, () => perf)
    perf = 10 * 60_000
    expect(clock()).toBe(t0 + 11 * 60_000)
    // Reload after the user set the device clock back by an hour: the saved point wins.
    const reloaded = steadyClock(start, storage, t0 - 3_600_000, () => 0)
    expect(reloaded()).toBe(t0 + 11 * 60_000)
  })
})
