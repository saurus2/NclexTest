import { loadDemoBank } from '../content/bank'
import { makeCatalog } from '../domain/catalog'
import type { CatalogEntry } from '../domain/catalog'

export type StudyBank = ReturnType<typeof readStudyBank>

export function readStudyBank() {
  const bank = loadDemoBank()
  return { ...bank, catalog: makeCatalog(bank.questions, bank.topics) }
}

export function summarizeQuestion(bank: StudyBank, { question, topics }: CatalogEntry) {
  const category = bank.categories.find(({ id }) => id === topics[0]?.categoryId)

  return {
    id: question.id,
    topic: topics[0]?.title.ko ?? '연습 문항',
    category: category?.label ?? '연습',
    kind: question.kind,
    prompt: question.stem,
    language: question.lang,
  }
}
