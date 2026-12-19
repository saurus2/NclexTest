import { describe, expect, it } from 'vitest'
import { loadDemoBank, loadPublishedBank, parseBank } from './bank'
import demoBank from './demo-bank.json'
import { publishedConcepts } from './published-concepts'
import { expandedEntries, expandedReviewGroups } from './published-expansion'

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

describe('published question bank', () => {
  it('covers every published concept with a sourced four-option question and keeps legacy IDs separate', () => {
    const bank = loadPublishedBank()
    expect(new Set(bank.questions.flatMap((question) => question.topicIds))).toEqual(
      new Set(publishedConcepts.map((concept) => concept.id)),
    )
    expect(new Set(bank.questions.map((question) => question.kind))).toEqual(
      new Set(['single_select', 'multiple_select']),
    )
    const legacyIds = new Set(loadDemoBank().questions.map(({ id }) => id))
    expect(new Set(bank.questions.map(({ stem }) => stem)).size).toBe(bank.questions.length)
    for (const question of bank.questions) {
      expect(question.options).toHaveLength(4)
      expect(new Set(question.options.map(({ text }) => text)).size).toBe(4)
      expect(legacyIds.has(question.id)).toBe(false)
      expect(question.topicIds).toHaveLength(1)
    }
  })

  it('pairs each new question with its sourced concept and expands every field', () => {
    for (const { concept, question } of expandedEntries) {
      expect(question.topicIds).toEqual([concept.id])
      expect(concept.reference.url).toMatch(/^https:\/\//)
    }
    expect(new Set(expandedEntries.map(({ concept }) => concept.categoryId))).toEqual(
      new Set(loadPublishedBank().categories.map(({ id }) => id)),
    )
    for (const group of expandedReviewGroups) expect(group.topicIds.length).toBeGreaterThan(0)
  })
})
