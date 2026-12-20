import { describe, expect, it } from 'vitest'
import { loadPublishedBank } from '../content/bank'
import type { StudySession } from './models'
import { apportion, buildMockQuestions, expireMockSession, formatClock, readiness, remainingMs } from './mock'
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

  it('apportions counts in proportion without exceeding what is available', () => {
    const shares = apportion(10, new Map([['a', 30], ['b', 10], ['c', 2]]))
    expect([...shares.values()].reduce((sum, value) => sum + value, 0)).toBe(10)
    expect(shares.get('a')).toBeGreaterThan(shares.get('b') ?? 0)
    expect(apportion(50, new Map([['a', 3], ['b', 4]]))).toEqual(new Map([['a', 3], ['b', 4]]))
  })

  it('builds a unique set spread over categories and difficulties, unseen first', () => {
    const picked = buildMockQuestions(bank.questions, bank.topics, 75, { random: seeded() })
    expect(picked).toHaveLength(75)
    expect(new Set(picked.map(({ id }) => id)).size).toBe(75)
    const categories = new Set(picked.map((question) => bank.topics.find(({ id }) => id === question.topicIds[0])?.categoryId))
    expect(categories.size).toBe(bank.categories.length)
    const hard = picked.filter(({ difficulty }) => difficulty === 3).length
    expect(hard).toBeGreaterThanOrEqual(12)
    expect(picked.filter(({ difficulty }) => difficulty === 2).length).toBeGreaterThan(hard)

    const seen = new Set(bank.questions.slice(0, 200).map(({ id }) => id))
    const fresh = buildMockQuestions(bank.questions, bank.topics, 25, { seen, random: seeded(3) })
    expect(fresh.filter(({ id }) => seen.has(id)).length).toBeLessThan(fresh.length)
    expect(buildMockQuestions(bank.questions, bank.topics, 999, { random: seeded() })).toHaveLength(bank.questions.length)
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
