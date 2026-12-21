import { expect, test } from 'vitest'
import { composeLoveNote, endNotes, loveNoteCount, quotes, randomCheer } from './cheers'

test('love notes come in thousands, stay short with an emoji, and never repeat back to back', () => {
  expect(loveNoteCount).toBeGreaterThan(10_000)
  const seen = new Set<string>()
  for (let index = 0; index < 500; index += 1) {
    const note = composeLoveNote()
    expect(note.length).toBeLessThanOrEqual(60)
    expect(note).toMatch(/^\p{Extended_Pictographic}/u)
    seen.add(note)
  }
  expect(seen.size).toBeGreaterThan(400)
  for (const note of endNotes) expect(note).toMatch(/\p{Extended_Pictographic}/u)
  for (const { text, by } of quotes) expect(text.length > 0 && by.length > 0).toBe(true)

  // Even a stuck random source does not show the same note or quote twice in a row.
  let calls = 0
  const stuck = () => (calls++ < 40 ? 0 : 0.99)
  const first = randomCheer(stuck)
  const second = randomCheer(stuck)
  expect(second.note).not.toBe(first.note)
  expect(second.quote.text).not.toBe(first.quote.text)
})
