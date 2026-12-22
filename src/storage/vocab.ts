import { useSyncExternalStore } from 'react'
import type { BlockKind, PartOfSpeech } from '../domain/vocab'
import { nextWordReview } from '../domain/vocab'

/** Jiwon's English vocabulary book, kept in this browser (localStorage) and included in backups. */
export interface WordContext { questionId: string; kind: BlockKind; en: string; ko: string; savedAt: string }
export type WordStatus = 'new' | 'unsure' | 'known' | 'mastered'
export interface SavedWord {
  lemma: string
  surface: string
  meaningKo: string
  pos?: PartOfSpeech
  med?: string
  /** Jiwon's own note about the word. */
  memo?: string
  contexts: WordContext[]
  savedAt: string
  updatedAt: string
  review: { status: WordStatus; streak: number; dueOn: string; reviews: number; lapses: number }
}
export type VocabBook = Record<string, SavedWord>

const key = 'nclex-vocab'
const event = 'nclex-vocab-change'
const maxContexts = 5
export const maxMemoLength = 300
let cache: VocabBook | undefined

const todayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** Keeps only well-formed words, so a hand-edited or imported file cannot break the app. */
export function parseVocab(value: unknown): VocabBook {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const book: VocabBook = {}
  for (const [lemma, raw] of Object.entries(value as Record<string, unknown>)) {
    const word = raw as Partial<SavedWord> | null
    if (!word || typeof word !== 'object' || typeof word.meaningKo !== 'string' || typeof word.updatedAt !== 'string') continue
    const review = word.review && typeof word.review === 'object' ? word.review : undefined
    book[lemma] = {
      lemma,
      surface: typeof word.surface === 'string' ? word.surface : lemma,
      meaningKo: word.meaningKo,
      pos: word.pos,
      med: typeof word.med === 'string' ? word.med : undefined,
      memo: typeof word.memo === 'string' && word.memo.trim() ? word.memo.slice(0, maxMemoLength) : undefined,
      contexts: Array.isArray(word.contexts) ? word.contexts.filter((context) => context && typeof context.en === 'string' && typeof context.questionId === 'string').slice(0, maxContexts) : [],
      savedAt: typeof word.savedAt === 'string' ? word.savedAt : word.updatedAt,
      updatedAt: word.updatedAt,
      review: {
        status: review && ['new', 'unsure', 'known', 'mastered'].includes(review.status) ? review.status : 'new',
        streak: Number(review?.streak) || 0,
        dueOn: typeof review?.dueOn === 'string' ? review.dueOn : todayKey(),
        reviews: Number(review?.reviews) || 0,
        lapses: Number(review?.lapses) || 0,
      },
    }
  }
  return book
}

function read(): VocabBook {
  if (cache) return cache
  try {
    cache = parseVocab(JSON.parse(localStorage.getItem(key) ?? '{}'))
  } catch {
    cache = {}
  }
  return cache
}

function write(next: VocabBook) {
  localStorage.setItem(key, JSON.stringify(next))
  cache = next
  window.dispatchEvent(new Event(event))
}

export function getVocab(): VocabBook {
  return read()
}

/** Saves a word, or adds this sentence to a word already saved. */
export function saveWord(word: { lemma: string; surface: string; meaningKo: string; pos?: PartOfSpeech; med?: string }, context?: Omit<WordContext, 'savedAt'>) {
  const now = new Date().toISOString()
  const book = read()
  const current = book[word.lemma]
  const contexts = current?.contexts ?? []
  const nextContexts = context && !contexts.some(({ questionId, en }) => questionId === context.questionId && en === context.en)
    ? [{ ...context, savedAt: now }, ...contexts].slice(0, maxContexts)
    : contexts
  write({
    ...book,
    [word.lemma]: current
      ? { ...current, contexts: nextContexts, updatedAt: now }
      : { ...word, contexts: nextContexts, savedAt: now, updatedAt: now, review: { status: 'new', streak: 0, dueOn: todayKey(), reviews: 0, lapses: 0 } },
  })
}

export function removeWord(lemma: string) {
  const next = { ...read() }
  delete next[lemma]
  write(next)
}

/** Saves (or, with empty text, deletes) the note on a word. Throws if the browser refuses storage. */
export function setWordMemo(lemma: string, text: string) {
  const book = read()
  const word = book[lemma]
  if (!word) return
  write({ ...book, [lemma]: { ...word, memo: text.trim().slice(0, maxMemoLength) || undefined, updatedAt: new Date().toISOString() } })
}

/** Records one flashcard answer. */
export function reviewWord(lemma: string, known: boolean, today = new Date()) {
  const book = read()
  const word = book[lemma]
  if (!word) return
  const next = nextWordReview(word.review.streak, known, today)
  write({
    ...book,
    [lemma]: {
      ...word,
      updatedAt: new Date().toISOString(),
      review: {
        status: next.mastered ? 'mastered' : known ? 'known' : 'unsure',
        streak: next.streak,
        dueOn: next.dueOn,
        reviews: word.review.reviews + 1,
        lapses: word.review.lapses + (known ? 0 : 1),
      },
    },
  })
}

export function isDue(word: SavedWord, today = new Date()) {
  return word.review.status !== 'mastered' && word.review.dueOn <= todayKey(today)
}

/** Adds words from a backup; a word already here wins if it is newer. */
export function mergeVocab(incoming: unknown) {
  const next = { ...read() }
  let added = 0
  for (const [lemma, word] of Object.entries(parseVocab(incoming))) {
    if (!next[lemma] || next[lemma].updatedAt < word.updatedAt) { next[lemma] = word; added += 1 }
  }
  if (added) write(next)
  return added
}

function subscribe(onChange: () => void) {
  const onStorage = (change: StorageEvent) => { if (change.key === key) { cache = undefined; onChange() } }
  window.addEventListener(event, onChange)
  window.addEventListener('storage', onStorage)
  return () => { window.removeEventListener(event, onChange); window.removeEventListener('storage', onStorage) }
}

const empty: VocabBook = {}
export function useVocab(): VocabBook {
  return useSyncExternalStore(subscribe, read, () => empty)
}
