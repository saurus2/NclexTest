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

export interface PhraseMatch { lemma: string; start: number; end: number }
const maxPhraseWords = 4

/** The dictionary phrase that starts at word `at` of `words`, longest first ("deep vein thrombosis" before "deep vein"). */
function phraseFrom(text: string, words: readonly Token[], at: number, glossary: Glossary): PhraseMatch | undefined {
  for (let size = Math.min(maxPhraseWords, words.length - at); size >= 2; size -= 1) {
    const part = words.slice(at, at + size)
    // Only words with nothing but spaces between them form a phrase.
    if (part.some((token, index) => index > 0 && text.slice(part[index - 1].start + part[index - 1].text.length, token.start).trim() !== '')) continue
    const last = part[size - 1]
    const head = part.slice(0, -1).map(({ text: word }) => normal(word)).join(' ')
    const lemma = resolveLemma(last.text, glossary)
    const key = [`${head} ${normal(last.text)}`, `${head} ${lemma}`].find((phrase) => glossary.entries[phrase])
    if (key) return { lemma: key, start: part[0].start, end: last.start + last.text.length }
  }
  return undefined
}

const wordTokens = (text: string) => tokenize(text).filter(({ word }) => word)

/** The longest dictionary phrase that covers the word at character `start`. */
export function phraseAt(text: string, start: number, glossary: Glossary): PhraseMatch | undefined {
  const words = wordTokens(text)
  const at = words.findIndex((token) => token.start === start)
  if (at < 0) return undefined
  let best: PhraseMatch | undefined
  for (let from = Math.max(0, at - maxPhraseWords + 1); from <= at; from += 1) {
    const match = phraseFrom(text, words, from, glossary)
    if (match && match.end > start && (!best || match.end - match.start > best.end - best.start)) best = match
  }
  return best
}

/** Every dictionary word and phrase in a text, each at its first place. */
export function termsIn(text: string, glossary: Glossary): PhraseMatch[] {
  const words = wordTokens(text)
  const found = new Map<string, PhraseMatch>()
  words.forEach((token, index) => {
    const lemma = resolveLemma(token.text, glossary)
    if (lemma && !found.has(lemma)) found.set(lemma, { lemma, start: token.start, end: token.start + token.text.length })
    const phrase = phraseFrom(text, words, index, glossary)
    if (phrase && !found.has(phrase.lemma)) found.set(phrase.lemma, phrase)
  })
  return [...found.values()]
}

/** Every lemma or phrase → the blocks it appears in, for examples and "n문제에 나와요". */
export function indexOccurrences(blocks: readonly TextBlock[], glossary: Glossary) {
  const index = new Map<string, TextBlock[]>()
  for (const block of blocks) {
    for (const { lemma } of termsIn(block.en, glossary)) {
      const list = index.get(lemma)
      if (list) list.push(block)
      else index.set(lemma, [block])
    }
  }
  return index
}

/** The English sentence that holds the lemma inside a block, for showing an example. */
export function exampleSentence(block: TextBlock, lemma: string, glossary: Glossary) {
  return exampleOf(block, lemma, glossary).sentence
}

/** The example sentence together with the word as it is written there ("administered" for "administer"). */
export function exampleOf(block: TextBlock, lemma: string, glossary: Glossary) {
  const match = termsIn(block.en, glossary).find((term) => term.lemma === lemma)
  return match
    ? { sentence: sentenceAt(block.en, match.start), surface: block.en.slice(match.start, match.end) }
    : { sentence: block.en, surface: lemma }
}

/** Korean ↔ English names of the medical terms in a question, for reading in Korean. */
export function koreanTerms(blocks: readonly TextBlock[], glossary: Glossary) {
  const found = new Map<string, { lemma: string; ko: string; surface: string; block: TextBlock; start: number }>()
  for (const block of blocks) {
    for (const { lemma, start, end } of termsIn(block.en, glossary)) {
      const entry = glossary.entries[lemma]
      if (found.has(lemma) || !(entry.med || entry.pos === 'abbr' || lemma.includes(' '))) continue
      // Show a pair only when the Korean text really uses that Korean name.
      // Endings drop off: "복부의" is found in "복부 수술".
      const ko = entry.ko.replace(/\([^)]*\)/g, ',').split(/[,;/]/).flatMap((name) => [name.trim(), name.trim().replace(/(적인|하다|한|의)$/, '')])
        .find((name) => name.length > 1 && block.ko.includes(name))
      if (ko) found.set(lemma, { lemma, ko, surface: block.en.slice(start, end), block, start })
    }
  }
  const pairs = [...found.values()]
  // "혈전증" adds nothing next to "심부정맥혈전증".
  return pairs.filter(({ ko }) => !pairs.some((other) => other.ko !== ko && other.ko.includes(ko)))
}

export interface WordExample { questionId: string; kind: BlockKind; optionId?: string; en: string; surface: string }
export interface CommonWord { lemma: string; ko: string; med: string; questions: number; example: WordExample }

/** A short sentence that shows the word, from a question stem when there is one. */
export function pickExample(blocks: readonly TextBlock[], lemma: string, glossary: Glossary): WordExample | undefined {
  const stems = blocks.filter(({ kind }) => kind === 'stem')
  return (stems.length ? stems : blocks).map((block) => {
    const { sentence, surface } = exampleOf(block, lemma, glossary)
    return { questionId: block.questionId, kind: block.kind, optionId: block.optionId, en: sentence, surface }
  }).sort((left, right) => left.en.length - right.en.length)[0]
}

/** The medical words that appear in the most questions. */
export function commonMedicalWords(blocks: readonly TextBlock[], glossary: Glossary, limit = 100): CommonWord[] {
  return [...indexOccurrences(blocks, glossary)]
    .flatMap(([lemma, list]) => {
      const { ko, med } = glossary.entries[lemma]
      return med ? [{ lemma, ko, med, questions: new Set(list.map(({ questionId }) => questionId)).size, list }] : []
    })
    .sort((left, right) => right.questions - left.questions || left.lemma.localeCompare(right.lemma, 'en'))
    .slice(0, limit)
    .map(({ list, ...word }) => ({ ...word, example: pickExample(list, word.lemma, glossary)! }))
}

/** One word a day in list order, skipping words already saved before today. */
export function wordOfTheDay<T extends { lemma: string }>(words: readonly T[], savedOn: (lemma: string) => string | undefined, today: Date): T | undefined {
  const day = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86_400_000)
  const date = localDay(today)
  for (let step = 0; step < words.length; step += 1) {
    const word = words[(day + step) % words.length]
    const saved = savedOn(word.lemma)
    if (!saved || localDay(new Date(saved)) >= date) return word
  }
  return undefined
}

function localDay(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Spelling answers ignore case, outer spaces and repeated spaces, nothing else. */
export function sameSpelling(answer: string, word: string) {
  const clean = (value: string) => value.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ')
  return clean(answer) === clean(word)
}

/** A text file Anki imports as notes: word, meaning, nursing note, example, Korean, memo. */
export function toAnkiText(words: readonly { lemma: string; meaningKo: string; med?: string; memo?: string; contexts: readonly { en: string; ko: string }[] }[]) {
  const cell = (value = '') => `"${value.replace(/\s+/g, ' ').trim().replace(/"/g, '""')}"`
  return [
    '#separator:tab',
    '#html:false',
    '#columns:단어\t뜻\t간호 메모\t예문\t예문 뜻\t내 메모',
    ...words.map((word) => [word.lemma, word.meaningKo, word.med, word.contexts[0]?.en, word.contexts[0]?.ko, word.memo].map(cell).join('\t')),
  ].join('\n') + '\n'
}

/** Flashcard schedule: "알아요" moves along 1/3/7/14/30 days, "헷갈려요" brings it back tomorrow. */
export function nextWordReview(streak: number, known: boolean, today: Date) {
  const nextStreak = known ? streak + 1 : 0
  const days = known ? reviewIntervals[Math.min(nextStreak, reviewIntervals.length) - 1] : 1
  const due = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days)
  return { streak: nextStreak, dueOn: localDay(due), mastered: nextStreak >= 5 }
}
