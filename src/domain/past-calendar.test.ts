import { describe, expect, it } from 'vitest'
import { heatLevel, indexByDay, isValidDay, monthCells, neighborDay, shiftDate } from './past-calendar'

const topic = (id: string, ...dates: (string | null)[]) => ({ id, title: id, englishTitle: '', categoryId: 'c', summary: '', occurrences: dates.map((date) => ({ raw: String(date), date })) })

describe('past exam calendar', () => {
  it('puts topics and recalls on their days, month-only recalls on their month, and the rest aside', () => {
    const index = indexByDay(
      [topic('a', '2026-09-15', '2026-09-15', '2026-06-25'), topic('b'), topic('c', null)],
      [{ date: '2026-09-15' }, { date: '2026-11' }, { date: null }],
    )
    expect(index.recordDays).toEqual(['2026-06-25', '2026-09-15'])
    expect(index.days.get('2026-09-15')).toEqual({ topics: [expect.objectContaining({ id: 'a' })], recalls: [{ date: '2026-09-15' }] })
    expect(index.monthOnly.get('2026-11')).toHaveLength(1)
    expect(index.undated.topics.map(({ id }) => id)).toEqual(['b', 'c'])
    expect(index.undated.recalls).toHaveLength(1)
  })

  it('lays out months Sunday first and moves between months safely', () => {
    const cells = monthCells(2026, 9)
    expect(cells.indexOf('2026-09-01')).toBe(2) // 1 Sep 2026 is a Tuesday
    expect(cells.length % 7).toBe(0)
    expect(cells.filter(Boolean)).toHaveLength(30)
    expect(shiftDate('2026-01-31', 1)).toBe('2026-02-28')
    expect(shiftDate('2026-12-15', 1)).toBe('2027-01-15')
    expect(shiftDate('2026-03-31', -12)).toBe('2025-03-31')
    expect(neighborDay(['2026-01-01', '2026-02-01', '2026-03-01'], '2026-02-01', -1)).toBe('2026-01-01')
    expect(neighborDay(['2026-01-01'], '2026-02-01', 1)).toBeUndefined()
    expect([0, 1, 5, 10].map((count) => heatLevel(count, 10))).toEqual([0, 1, 2, 4])
    expect(isValidDay('2026-09-15')).toBe(true)
    expect(isValidDay('2026-9-15')).toBe(false)
  })
})
