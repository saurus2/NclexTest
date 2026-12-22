import { expect, test } from 'vitest'
import { commonMedicalWords, exampleOf, exampleSentence, indexOccurrences, koreanTerms, nextWordReview, phraseAt, resolveLemma, sameSpelling, sentenceAt, toAnkiText, tokenize, wordOfTheDay } from './vocab'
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

const medical: Glossary = {
  version: 1,
  entries: {
    vein: { ko: '정맥', pos: 'n' }, thrombosis: { ko: '혈전증', pos: 'n', med: '혈전' }, deep: { ko: '깊은', pos: 'adj' },
    'deep vein thrombosis': { ko: '심부정맥혈전증 (DVT)', pos: 'phrase', med: '마사지 금지' },
    'kidney stone': { ko: '신장결석', pos: 'phrase', med: '수분 섭취' }, stone: { ko: '돌', pos: 'n' }, kidney: { ko: '신장, 콩팥', pos: 'n' },
  },
  forms: {},
}

test('phraseAt finds the longest phrase around a word, also in the plural, but not across punctuation', () => {
  const text = 'A client has deep vein thrombosis and kidney stones.'
  expect(phraseAt(text, text.indexOf('vein'), medical)).toEqual({ lemma: 'deep vein thrombosis', start: 13, end: 33 })
  expect(phraseAt(text, text.indexOf('stones'), medical)?.lemma).toBe('kidney stone')
  expect(phraseAt(text, text.indexOf('client'), medical)).toBeUndefined()
  const split = 'The kidney, stone cold.'
  expect(phraseAt(split, split.indexOf('kidney'), medical)).toBeUndefined()
})

test('examples and counts work for phrases', () => {
  const block = (questionId: string, en: string, ko = '…') => ({ questionId, kind: 'stem' as const, en, ko })
  const blocks = [block('q1', 'Rest. Kidney stones hurt.'), block('q2', 'A kidney stone.'), block('q2', 'Thrombosis.')]
  expect(exampleOf(blocks[0], 'kidney stone', medical)).toEqual({ sentence: 'Kidney stones hurt.', surface: 'Kidney stones' })
  expect(commonMedicalWords(blocks, medical, 1)).toEqual([{
    lemma: 'kidney stone', ko: '신장결석', med: '수분 섭취', questions: 2,
    example: { questionId: 'q2', kind: 'stem', optionId: undefined, en: 'A kidney stone.', surface: 'kidney stone' },
  }])
})

test('Korean terms pair only names that the Korean text uses', () => {
  const block = { questionId: 'q1', kind: 'stem' as const, en: 'Deep vein thrombosis and a kidney stone.', ko: '심부정맥혈전증 환자가 옆구리가 아픕니다.' }
  expect(koreanTerms([block], medical).map(({ lemma, ko }) => [lemma, ko])).toEqual([['deep vein thrombosis', '심부정맥혈전증']])
})

test('word of the day moves daily and skips words saved on earlier days', () => {
  const words = [{ lemma: 'a' }, { lemma: 'b' }, { lemma: 'c' }]
  const today = new Date(2030, 0, 10, 9)
  const first = wordOfTheDay(words, () => undefined, today)!
  expect(wordOfTheDay(words, () => undefined, new Date(2030, 0, 11, 9))).not.toEqual(first)
  // Saved today: the card stays on the same word; saved earlier: it moves on.
  expect(wordOfTheDay(words, (lemma) => lemma === first.lemma ? today.toISOString() : undefined, today)).toEqual(first)
  expect(wordOfTheDay(words, (lemma) => lemma === first.lemma ? new Date(2030, 0, 1).toISOString() : undefined, today)).not.toEqual(first)
  expect(wordOfTheDay(words, () => new Date(2030, 0, 1).toISOString(), today)).toBeUndefined()
})

test('spelling check and Anki file', () => {
  expect(sameSpelling('  Deep  vein thrombosis ', 'deep vein thrombosis')).toBe(true)
  expect(sameSpelling('deepvein', 'deep vein')).toBe(false)
  const file = toAnkiText([{ lemma: 'dyspnea', meaningKo: '호흡곤란', contexts: [{ en: 'Says "I\tcan\'t".', ko: '예문' }] }])
  expect(file.split('\n')[3]).toBe('"dyspnea"\t"호흡곤란"\t""\t"Says ""I can\'t""."\t"예문"\t""')
})
