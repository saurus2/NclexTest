import type { Attempt, PracticeQuestion, Topic } from './models'

export interface CatalogEntry {
  question: PracticeQuestion
  topics: Topic[]
  searchText: string
}

const normalize = (text: string) => text.normalize('NFC').toLowerCase()

export function makeCatalog(questions: readonly PracticeQuestion[], topics: readonly Topic[]) {
  const topicsById = new Map(topics.map((topic) => [topic.id, topic]))
  return questions.map<CatalogEntry>((question) => {
    const related = question.topicIds.flatMap((id) => {
      const topic = topicsById.get(id)
      return topic ? [topic] : []
    })
    const searchText = normalize([
      question.stem,
      ...related.flatMap(({ title, tags }) => [title.ko, title.en, ...tags]),
    ].join('\n'))

    return { question, topics: related, searchText }
  })
}

export function searchCatalog(catalog: readonly CatalogEntry[], query: string, categoryId: string) {
  const tokens = normalize(query).trim().split(/\s+/).filter(Boolean)
  return catalog.filter(({ topics, searchText }) =>
    (!categoryId || topics.some((topic) => topic.categoryId === categoryId)) &&
    tokens.every((token) => searchText.includes(token)),
  )
}

export function latestIncorrectIds(attempts: readonly Attempt[]) {
  return new Set(
    attempts.filter(({ outcome }) => outcome === 'incorrect').map(({ questionId }) => questionId),
  )
}
