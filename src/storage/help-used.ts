import { useSyncExternalStore } from 'react'

/** Questions answered after looking at a word or the Korean text, by `sessionId:itemId` (localStorage, in backups). */
export type HelpUsed = Record<string, string>

const key = 'nclex-help-used'
const event = 'nclex-help-used-change'
const maxEntries = 3000
let cache: HelpUsed | undefined

export const helpKey = (sessionId: string, itemId: string) => `${sessionId}:${itemId}`

export function parseHelpUsed(value: unknown): HelpUsed {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
}

function read(): HelpUsed {
  if (cache) return cache
  try {
    cache = parseHelpUsed(JSON.parse(localStorage.getItem(key) ?? '{}'))
  } catch {
    cache = {}
  }
  return cache
}

function write(next: HelpUsed) {
  // Oldest marks go first when the list is full.
  const entries = Object.entries(next).sort(([, left], [, right]) => left.localeCompare(right)).slice(-maxEntries)
  cache = Object.fromEntries(entries)
  try {
    localStorage.setItem(key, JSON.stringify(cache))
  } catch {
    // Storage blocked: the mark lasts for this visit.
  }
  window.dispatchEvent(new Event(event))
}

export const getHelpUsed = read

export function markHelpUsed(sessionId: string, itemId: string) {
  const id = helpKey(sessionId, itemId)
  if (!read()[id]) write({ ...read(), [id]: new Date().toISOString() })
}

export function mergeHelpUsed(incoming: unknown) {
  const added = parseHelpUsed(incoming)
  if (Object.keys(added).length) write({ ...added, ...read() })
}

function subscribe(onChange: () => void) {
  const onStorage = (change: StorageEvent) => { if (change.key === key) { cache = undefined; onChange() } }
  window.addEventListener(event, onChange)
  window.addEventListener('storage', onStorage)
  return () => { window.removeEventListener(event, onChange); window.removeEventListener('storage', onStorage) }
}

const empty: HelpUsed = {}
export function useHelpUsed() {
  return useSyncExternalStore(subscribe, read, () => empty)
}
