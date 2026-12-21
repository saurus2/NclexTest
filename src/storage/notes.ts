import { useSyncExternalStore } from 'react'

/** Personal wrong-answer notes, one per question, kept in this browser (localStorage) and included in backups. */
export interface Note { text: string; updatedAt: string }
export type Notes = Record<string, Note>

const key = 'nclex-notes'
const event = 'nclex-notes-change'
export const maxNoteLength = 2000
let cache: Notes | undefined

function read(): Notes {
  if (cache) return cache
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    cache = parseNotes(parsed)
  } catch {
    cache = {}
  }
  return cache
}

/** Keeps only well-formed notes, so a hand-edited or imported file cannot break the app. */
export function parseNotes(value: unknown): Notes {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const notes: Notes = {}
  for (const [id, note] of Object.entries(value as Record<string, unknown>)) {
    if (!note || typeof note !== 'object') continue
    const { text, updatedAt } = note as Partial<Note>
    if (typeof text === 'string' && text.trim() && typeof updatedAt === 'string') notes[id] = { text: text.slice(0, maxNoteLength), updatedAt }
  }
  return notes
}

function write(next: Notes) {
  localStorage.setItem(key, JSON.stringify(next))
  cache = next
  window.dispatchEvent(new Event(event))
}

export function getNotes(): Notes {
  return read()
}

/** Saves (or, with empty text, deletes) a note. Throws if the browser refuses storage. */
export function setNote(questionId: string, text: string) {
  const next = { ...read() }
  const trimmed = text.trim().slice(0, maxNoteLength)
  if (trimmed) next[questionId] = { text: trimmed, updatedAt: new Date().toISOString() }
  else delete next[questionId]
  write(next)
}

/** Adds notes from a backup; a note already here wins if it is newer. */
export function mergeNotes(incoming: Notes) {
  const next = { ...read() }
  let added = 0
  for (const [id, note] of Object.entries(parseNotes(incoming))) {
    if (!next[id] || next[id].updatedAt < note.updatedAt) { next[id] = note; added += 1 }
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

export function useNotes(): Notes {
  return useSyncExternalStore(subscribe, read, () => ({}))
}
