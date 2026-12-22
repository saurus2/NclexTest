import { expect, test } from 'vitest'
import { readStudyBank } from '../app/study-bank'
import { commonMedicalWords } from '../domain/vocab'
import type { Glossary } from '../domain/vocab'
import glossary from './glossary-en.json'
import { questionBlocks } from './question-blocks'

// common-words.json is generated: after adding questions or dictionary entries, run `npx vitest run -u`.
test('common-words.json lists the 100 medical words that appear in the most questions', async () => {
  const blocks = readStudyBank().practiceQuestions.flatMap(questionBlocks)
  const words = commonMedicalWords(blocks, glossary as Glossary)
  expect(words).toHaveLength(100)
  await expect(`${JSON.stringify(words, null, 1)}\n`).toMatchFileSnapshot('./common-words.json')
})
