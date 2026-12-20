import { loadDemoBank, loadPublishedBank } from '../content/bank'
import { makeCatalog } from '../domain/catalog'
import type { CatalogEntry } from '../domain/catalog'
import { localizeQuestion } from '../content/translations'
import type { QuestionLanguage } from '../content/translations'

export type StudyBank = ReturnType<typeof readStudyBank>

export function readStudyBank() {
  const bank = loadPublishedBank()
  const legacy = loadDemoBank()
  const practiceCatalog = makeCatalog(bank.questions, bank.topics)
  return {
    bankVersion: bank.bankVersion,
    practiceCatalog,
    practiceCategories: bank.categories,
    practiceTopics: bank.topics,
    practiceQuestions: bank.questions,
    categories: [...bank.categories, ...legacy.categories],
    questions: [...bank.questions, ...legacy.questions],
    catalog: [...practiceCatalog, ...makeCatalog(legacy.questions, legacy.topics)],
  }
}

export function summarizeQuestion(bank: StudyBank, { question: original, topics }: CatalogEntry, language: QuestionLanguage = 'ko') {
  const category = bank.categories.find(({ id }) => id === topics[0]?.categoryId)
  const question = localizeQuestion(original, language)
  const english = question.lang === 'en' && original.lang !== 'en'

  return {
    id: question.id,
    topic: (english ? topics[0]?.title.en : topics[0]?.title.ko) ?? '연습 문항',
    category: category?.label ?? '연습',
    kind: question.kind,
    prompt: question.stem,
    language: question.lang,
    origin: question.origin,
    difficulty: question.difficulty,
  }
}
