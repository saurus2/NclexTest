import { expect, test } from 'vitest'
import { exampleSentence, indexOccurrences, nextWordReview, resolveLemma, sentenceAt, tokenize } from './vocab'
import type { Glossary } from './vocab'

const glossary: Glossary = {
  version: 1,
  entries: {
    administer: { ko: '투여하다', pos: 'v' }, client: { ko: '대상자', pos: 'n' }, take: { ko: '먹다, 복용하다', pos: 'v' },
    symptom: { ko: '증상', pos: 'n' }, 'year-old': { ko: '…세의', pos: 'adj' }, dyspnea: { ko: '호흡곤란', pos: 'n', med: '숨참' }, old: { ko: '나이 든', pos: 'adj' },
  },
  forms: { taken: 'take', took: 'take' },
}

test('tokenize keeps text and marks words', () => {
  const tokens = tokenize("The client's dyspnea, 72-year-old.")
  expect(tokens.map(({ text }) => text).join('')).toBe("The client's dyspnea, 72-year-old.")
  expect(tokens.filter(({ word }) => word).map(({ word }) => word)).toEqual(['The', "client's", 'dyspnea', 'year-old'])
})

test('resolveLemma finds dictionary forms', () => {
  expect(resolveLemma('Administered', glossary)).toBe('administer')
  expect(resolveLemma("client's", glossary)).toBe('client')
  expect(resolveLemma('symptoms', glossary)).toBe('symptom')
  expect(resolveLemma('taken', glossary)).toBe('take')
  expect(resolveLemma('year-old', glossary)).toBe('year-old')
  expect(resolveLemma('zzz', glossary)).toBeUndefined()
})

test('sentences, examples and occurrence index', () => {
  const text = 'The nurse checks vitals. The client reports dyspnea at rest. Call the provider.'
  expect(sentenceAt(text, text.indexOf('dyspnea'))).toBe('The client reports dyspnea at rest.')
  const block = { questionId: 'q1', kind: 'stem' as const, en: text, ko: '…' }
  expect(exampleSentence(block, 'dyspnea', glossary)).toBe('The client reports dyspnea at rest.')
  const index = indexOccurrences([block, { ...block, questionId: 'q2', en: 'No dyspnea. Dyspnea again.' }], glossary)
  expect(index.get('dyspnea')?.map(({ questionId }) => questionId)).toEqual(['q1', 'q2'])
})

test('word flashcard schedule', () => {
  const today = new Date(2030, 0, 10)
  expect(nextWordReview(0, true, today)).toEqual({ streak: 1, dueOn: '2030-01-11', mastered: false })
  expect(nextWordReview(1, true, today).dueOn).toBe('2030-01-13')
  expect(nextWordReview(4, true, today)).toEqual({ streak: 5, dueOn: '2030-02-09', mastered: true })
  expect(nextWordReview(3, false, today)).toEqual({ streak: 0, dueOn: '2030-01-11', mastered: false })
})
