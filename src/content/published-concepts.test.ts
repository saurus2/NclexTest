import { expect, test } from 'vitest'
import { publicArchive } from './archive'
import { publishedReviewGroups } from './published-concepts'

test('each public concept has a source, belongs to a group and carries no sourced exam records', () => {
  const ids = publicArchive.topics.map(({ id }) => id)
  const grouped = publishedReviewGroups.flatMap(({ topicIds }) => topicIds)
  expect(new Set(ids).size).toBe(ids.length)
  expect(new Set(publicArchive.topics.map(({ title }) => title)).size).toBe(ids.length)
  expect([...grouped].sort()).toEqual([...ids].sort())
  expect(new Set(publicArchive.topics.map(({ categoryId }) => categoryId)).size).toBe(8)
  for (const topic of publicArchive.topics) {
    expect(topic.reference?.url).toMatch(/^https:\/\//)
    expect(topic.occurrences).toEqual([])
  }
})
