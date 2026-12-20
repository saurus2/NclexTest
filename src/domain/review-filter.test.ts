import { describe, expect, it } from 'vitest'
import { applyFilter, emptyFilter, groupRows, parseFilter, sortRows, writeFilter } from './review-filter'
import type { ReviewRow } from './review-filter'

const now = new Date(2026, 11, 20, 15).getTime()
const day = 86_400_000
const row = (id: string, patch: Partial<ReviewRow>): ReviewRow => ({
  id, categoryKey: 'cat-med', categoryLabel: '성인', need: 'safety', difficulty: 2, kind: 'single_select',
  at: now - day, result: 'wrong', misses: 1, text: id, ...patch,
})
const rows = [
  row('a', { difficulty: 3, at: now - 2 * 60_000, misses: 3 }),
  row('b', { categoryKey: 'cat-peds', categoryLabel: '아동', need: 'pharmacological', at: now - 40 * day }),
  row('c', { difficulty: 1, result: 'partial', kind: 'multiple_select', at: null, text: 'digoxin' }),
]

describe('review filters', () => {
  it('filters by any combination and by period', () => {
    expect(applyFilter(rows, { ...emptyFilter, cat: ['cat-med'] }, now).map(({ id }) => id)).toEqual(['a', 'c'])
    expect(applyFilter(rows, { ...emptyFilter, level: ['3', '1'], result: ['wrong'] }, now).map(({ id }) => id)).toEqual(['a'])
    expect(applyFilter(rows, { ...emptyFilter, period: 'today' }, now).map(({ id }) => id)).toEqual(['a'])
    expect(applyFilter(rows, { ...emptyFilter, period: 'older' }, now).map(({ id }) => id)).toEqual(['b'])
    expect(applyFilter(rows, { ...emptyFilter, q: 'DIGOXIN' }, now).map(({ id }) => id)).toEqual(['c'])
    // Counting a dimension ignores its own selection.
    expect(applyFilter(rows, { ...emptyFilter, cat: ['cat-peds'] }, now, 'cat')).toHaveLength(3)
  })

  it('sorts and groups', () => {
    expect(sortRows(rows, 'missed').map(({ id }) => id)[0]).toBe('a')
    expect(sortRows(rows, 'oldest').map(({ id }) => id)).toEqual(['c', 'b', 'a'])
    expect(sortRows(rows, 'easiest').map(({ id }) => id)[0]).toBe('c')
    expect(groupRows(rows, 'date', now).map(({ label }) => label)).toEqual(['오늘', '2026년 11월', '날짜 없음'])
    expect(groupRows(rows, 'category', now).map(({ label, rows: list }) => `${label}${list.length}`)).toEqual(['성인2', '아동1'])
  })

  it('round-trips through the URL and keeps other params', () => {
    const params = writeFilter(new URLSearchParams('tab=bookmarked'), { ...emptyFilter, cat: ['x', 'y'], level: ['3'], period: '7', sort: 'recent', group: 'level', q: '약' })
    expect(params.get('tab')).toBe('bookmarked')
    expect(parseFilter(params)).toEqual({ ...emptyFilter, cat: ['x', 'y'], level: ['3'], period: '7', sort: 'recent', group: 'level', q: '약' })
    expect(parseFilter(new URLSearchParams('sort=bogus&group=nope'))).toEqual(emptyFilter)
  })
})
