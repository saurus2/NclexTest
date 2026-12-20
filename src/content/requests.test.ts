import { describe, expect, it } from 'vitest'
import { findResolution, normalizeRequest, readOpenRequests, requestMessage, resolvedRequests } from './requests'

describe('request board', () => {
  it('matches a request regardless of check marks, spacing and closing punctuation', () => {
    expect(normalizeRequest('☐ 영어로 문제풀게 해주세요')).toBe(normalizeRequest('✅영어로  문제풀게 해주세요.'))
    expect(findResolution('☐ 영어로 문제풀게 해주세요')?.id).toBe('english-questions')
    expect(findResolution('그래프를 보여 주세요')).toBeUndefined()
    expect(findResolution('   ')).toBeUndefined()
  })

  it('formats open requests as ☐ lines for Claude', () => {
    expect(requestMessage([{ text: ' 첫 요청 ' }, { text: '둘째 요청' }])).toBe('☐ 첫 요청\n☐ 둘째 요청')
  })

  it('ignores broken stored data and keeps resolved entries unique', () => {
    expect(readOpenRequests({ getItem: () => '{oops' })).toEqual([])
    expect(readOpenRequests({ getItem: () => '[{"id":1}]' })).toEqual([])
    expect(new Set(resolvedRequests.map(({ id }) => id)).size).toBe(resolvedRequests.length)
  })
})
