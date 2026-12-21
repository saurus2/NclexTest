import { describe, expect, it } from 'vitest'
import { parseNotes } from '../storage/notes'
import { parseBackup } from './backup'

const session = {
  id: 's1', version: 2, bankVersion: 'published-11', status: 'completed', currentItemId: 'i1', createdAt: '2026-12-20T01:00:00.000Z',
  items: [{ id: 'i1', questionId: 'q1', questionRevision: 1, optionOrder: ['a', 'b'], draftOptionIds: [], state: 'answered' }],
}
const attempt = {
  sessionId: 's1', itemId: 'i1', questionId: 'q1', questionRevision: 1, selectedOptionIds: ['a'], outcome: 'incorrect',
  submittedAt: '2026-12-20T01:01:00.000Z', scoringRuleVersion: 2, points: 0, maxPoints: 1,
}

describe('backup files', () => {
  it('keeps well-formed records and counts the rest as skipped', () => {
    const data = parseBackup({
      app: 'nclex-test-study', sessions: [session, { id: 3 }], attempts: [attempt, { ...attempt, outcome: 'maybe' }],
      bookmarks: [{ questionId: 'q1', createdAt: '2026-12-20T01:02:00.000Z' }, { questionId: '' }],
      notes: { q1: { text: '칼륨 전 소변량', updatedAt: '2026-12-20T01:03:00.000Z' } },
    })
    expect(data.sessions).toHaveLength(1)
    expect(data.attempts).toHaveLength(1)
    expect(data.bookmarks).toHaveLength(1)
    expect(data.skipped).toBe(3)
    expect(parseNotes(data.notes)).toEqual({ q1: { text: '칼륨 전 소변량', updatedAt: '2026-12-20T01:03:00.000Z' } })
  })

  it('rejects files from elsewhere and drops broken notes', () => {
    expect(() => parseBackup({ sessions: [] })).toThrow('이 앱에서 내보낸 기록 파일이 아니에요.')
    expect(parseNotes({ a: { text: '  ', updatedAt: 'x' }, b: 'no', c: { text: 'ok', updatedAt: '2026-12-20' } })).toEqual({ c: { text: 'ok', updatedAt: '2026-12-20' } })
    expect(parseNotes([1, 2])).toEqual({})
  })
})
