import { describe, expect, it } from 'vitest'
import { loadDemoBank, parseBank } from './bank'
import demoBank from './demo-bank.json'

describe('demo bank', () => {
  it('loads exactly a synthetic single-choice and a multiple-choice question', () => {
    expect(loadDemoBank().questions.map(({ kind }) => kind)).toEqual([
      'single_select',
      'multiple_select',
    ])
  })

  it('rejects answer IDs outside the question', () => {
    const invalid = structuredClone(demoBank)
    invalid.questions[0].correctOptionId = 'missing-option'
    expect(() => parseBank(invalid)).toThrow(/정답 참조/)
  })
})
