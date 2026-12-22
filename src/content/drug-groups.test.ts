import { expect, test } from 'vitest'
import { drugGroups } from './drug-groups'
import glossary from './glossary-en.json'

test('every drug in the groups is in the dictionary, once', () => {
  const words = drugGroups.flatMap(({ words: list }) => list)
  expect(words.filter((word) => !(word in glossary.entries))).toEqual([])
  expect(new Set(words).size).toBe(words.length)
})
