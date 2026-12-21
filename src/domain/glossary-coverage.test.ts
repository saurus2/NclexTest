import { expect, test } from 'vitest'
import glossaryFile from '../content/glossary-en.json'
import translations from '../content/translations-en.json'
import { resolveLemma, tokenize } from './vocab'
import type { Glossary } from './vocab'

test('the bundled glossary knows almost every word in the English questions', () => {
  const glossary = glossaryFile as Glossary
  const stop = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'is', 'are', 'be', 'it', 'as', 'by', 'for', 'with', 'this', 'that'])
  let total = 0
  const missing = new Map<string, number>()
  for (const question of Object.values(translations as Record<string, { stem: string; options: Record<string, string>; explanation: string }>)) {
    for (const text of [question.stem, question.explanation, ...Object.values(question.options)]) {
      for (const { word } of tokenize(text)) {
        if (!word || word.length < 2 || stop.has(word.toLowerCase())) continue
        total += 1
        if (!resolveLemma(word, glossary)) missing.set(word.toLowerCase(), (missing.get(word.toLowerCase()) ?? 0) + 1)
      }
    }
  }
  const missed = [...missing.values()].reduce((sum, value) => sum + value, 0)
  console.log('coverage', ((1 - missed / total) * 100).toFixed(1), '%; top missing', [...missing].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([word]) => word).join(' '))
  expect(missed / total).toBeLessThan(0.05)
})
