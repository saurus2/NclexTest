import { z } from 'zod'
import type { PracticeQuestion, Topic } from '../domain/models'
import { correctOptionIds } from '../domain/study'
import demoBank from './demo-bank.json'
import { publishedCategories, publishedConcepts } from './published-concepts'
import { expandedEntries } from './published-expansion'
import publishedQuestions from './published-questions.json'

const text = z.string().trim().min(1)
const questionDetails = z.object({
  id: text,
  revision: z.number().int().positive(),
  topicIds: z.array(text).min(1),
  lang: z.enum(['ko', 'en']),
  origin: z.enum(['generated', 'web', 'recalled']),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  clientNeed: z.enum(['management', 'safety', 'health-promotion', 'psychosocial', 'basic-care', 'pharmacological', 'risk-reduction', 'physiological-adaptation']),
  stem: text,
  options: z.array(z.object({ id: text, text })).min(2),
  explanation: text,
})
const question = z.discriminatedUnion('kind', [
  questionDetails.extend({ kind: z.literal('single_select'), correctOptionId: text }),
  questionDetails.extend({ kind: z.literal('multiple_select'), correctOptionIds: z.array(text).min(2) }),
])
const bankSchema = z.object({
  bankSchemaVersion: z.literal(1),
  bankVersion: text,
  categories: z.array(z.object({ id: text, label: text })).min(1),
  topics: z.array(z.object({
    id: text,
    categoryId: text,
    title: z.object({ ko: text, en: text }),
    tags: z.array(text),
  })).min(1),
  questions: z.array(question).min(1),
})

interface QuestionBank {
  bankSchemaVersion: 1
  bankVersion: string
  categories: { id: string; label: string }[]
  topics: Topic[]
  questions: PracticeQuestion[]
}

function uniqueIds(ids: string[], context: string) {
  if (new Set(ids).size !== ids.length) {
    throw new Error(`${context}에 중복 ID가 있습니다.`)
  }
}

export function parseBank(input: unknown): QuestionBank {
  const bank = bankSchema.parse(input)
  uniqueIds(bank.categories.map(({ id }) => id), '분야')
  const categoryIds = new Set(bank.categories.map(({ id }) => id))
  if (bank.topics.some(({ categoryId }) => !categoryIds.has(categoryId))) {
    throw new Error('주제의 분야 참조가 올바르지 않습니다.')
  }
  uniqueIds(bank.topics.map(({ id }) => id), '주제')
  uniqueIds(bank.questions.map(({ id }) => id), '문항')
  const topicIds = new Set(bank.topics.map(({ id }) => id))

  for (const entry of bank.questions) {
    const options = entry.options.map(({ id }) => id)
    const correct = [...correctOptionIds(entry)]
    uniqueIds(entry.topicIds, entry.id)
    uniqueIds(options, entry.id)
    uniqueIds(correct, entry.id)
    if (
      entry.topicIds.some((id) => !topicIds.has(id)) ||
      correct.some((id) => !options.includes(id)) ||
      correct.length >= options.length
    ) {
      throw new Error(`${entry.id}의 주제 또는 정답 참조가 올바르지 않습니다.`)
    }
  }

  return bank
}

export function loadDemoBank(): QuestionBank {
  return parseBank(demoBank)
}

export function loadPublishedBank(): QuestionBank {
  const bank = parseBank({
    bankSchemaVersion: 1,
    bankVersion: 'published-11',
    categories: publishedCategories,
    topics: publishedConcepts.map(({ id, categoryId, title, englishTitle, tag }) => ({
      id,
      categoryId,
      title: { ko: title, en: englishTitle },
      tags: [tag],
    })),
    questions: [...publishedQuestions, ...expandedEntries.map(({ question }) => question)],
  })
  // Recalled exam items stay in the local build only (NCSBN candidate rules).
  if (bank.questions.some(({ origin }) => origin === 'recalled')) {
    throw new Error('공개 문제은행에는 기출 문항을 넣을 수 없습니다.')
  }
  return bank
}
