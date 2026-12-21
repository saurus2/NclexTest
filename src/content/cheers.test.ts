import { expect, test } from 'vitest'
import { endNotes, loveNotes, pick, quotes } from './cheers'

test('cheers stay short, carry an emoji and pick the same note for the same question and day', () => {
  for (const note of [...loveNotes, ...endNotes]) {
    expect(note.length).toBeLessThanOrEqual(40)
    expect(note).toMatch(/\p{Extended_Pictographic}/u)
  }
  for (const { text, by } of quotes) expect(text.length > 0 && by.length > 0).toBe(true)
  expect(pick(loveNotes, 'q1', 'Mon')).toBe(pick(loveNotes, 'q1', 'Mon'))
  expect(new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((seed) => pick(loveNotes, seed, 'Mon'))).size).toBeGreaterThan(1)
})
