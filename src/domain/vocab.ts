/**
 * English word help for the English question mode: split text into tappable words, find a word's
 * dictionary form in the bundled glossary, and pick the sentence a word sits in.
 */
import { reviewIntervals } from './today-review'

export type PartOfSpeech = 'n' | 'v' | 'adj' | 'adv' | 'prep' | 'conj' | 'pron' | 'det' | 'num' | 'abbr' | 'phrase' | 'name'
export interface GlossaryEntry { ko: string; pos: PartOfSpeech; med?: string }
export interface Glossary {
  version: 1
  entries: Record<string, GlossaryEntry>
  /** Inflected or variant form → dictionary form. */
  forms: Record<string, string>
}

export interface Token { text: string; word?: string; start: number }
const wordPattern = /[A-Za-z][A-Za-z'’-]*[A-Za-z]|[A-Za-z]/g

export function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  let last = 0
  for (const match of text.matchAll(wordPattern)) {
    const start = match.index ?? 0
    if (start > last) tokens.push({ text: text.slice(last, start), start: last })
    tokens.push({ text: match[0], word: match[0], start })
    last = start + match[0].length
  }
  if (last < text.length) tokens.push({ text: text.slice(last), start: last })
  return tokens
}

const normal = (word: string) => word.toLowerCase().replace(/’/g, "'").replace(/'s$/, '').replace(/^-+|-+$/g, '')

/** The glossary headword for a word as written, or undefined when the glossary does not know it. */
export function resolveLemma(surface: string, glossary: Glossary): string | undefined {
  const known = (word: string | undefined): string | undefined => {
    if (!word) return undefined
    const form = glossary.forms[word]
    if (form && form !== word) return known(form)
    return glossary.entries[word] ? word : undefined
  }
  const word = normal(surface)
  const direct = known(word) ?? known(surface.replace(/’/g, "'"))
  if (direct) return direct
  const candidates: string[] = []
  for (const [suffix, replace] of [['ies', 'y'], ['ied', 'y'], ['es', ''], ['s', ''], ['ing', ''], ['ing', 'e'], ['ed', ''], ['ed', 'e'], ['d', ''], ['ly', ''], ['er', ''], ['est', '']] as const) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) {
      const base = word.slice(0, -suffix.length) + replace
      candidates.push(base)
      if (/(.)\1$/.test(base)) candidates.push(base.slice(0, -1))
    }
  }
  for (const candidate of candidates) {
    const found = known(candidate)
    if (found) return found
  }
  if (word.includes('-')) return known(word.split('-').at(-1))
  return undefined
}

/** The sentence of `text` that contains the character at `index`. */
export function sentenceAt(text: string, index: number): string {
  const before = text.slice(0, index)
  const start = Math.max(before.lastIndexOf('. '), before.lastIndexOf('? '), before.lastIndexOf('! '))
  const after = text.slice(index).search(/[.?!](\s|$)/)
  return text.slice(start < 0 ? 0 : start + 2, after < 0 ? text.length : index + after + 1).trim()
}

export type BlockKind = 'stem' | 'option' | 'explanation'
export interface TextBlock { questionId: string; kind: BlockKind; optionId?: string; en: string; ko: string }

/** Every lemma → the blocks it appears in, for examples and "n문제에 나와요". */
export function indexOccurrences(blocks: readonly TextBlock[], glossary: Glossary) {
  const index = new Map<string, TextBlock[]>()
  for (const block of blocks) {
    const seen = new Set<string>()
    for (const { word } of tokenize(block.en)) {
      const lemma = word && resolveLemma(word, glossary)
      if (!lemma || seen.has(lemma)) continue
      seen.add(lemma)
      const list = index.get(lemma)
      if (list) list.push(block)
      else index.set(lemma, [block])
    }
  }
  return index
}

/** The English sentence that holds the lemma inside a block, for showing an example. */
export function exampleSentence(block: TextBlock, lemma: string, glossary: Glossary) {
  const token = tokenize(block.en).find(({ word }) => word && resolveLemma(word, glossary) === lemma)
  return token ? sentenceAt(block.en, token.start) : block.en
}

/** Flashcard schedule: "알아요" moves along 1/3/7/14/30 days, "헷갈려요" brings it back tomorrow. */
export function nextWordReview(streak: number, known: boolean, today: Date) {
  const nextStreak = known ? streak + 1 : 0
  const days = known ? reviewIntervals[Math.min(nextStreak, reviewIntervals.length) - 1] : 1
  const due = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days)
  const pad = (value: number) => String(value).padStart(2, '0')
  return { streak: nextStreak, dueOn: `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}`, mastered: nextStreak >= 5 }
}
