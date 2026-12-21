import { useSyncExternalStore } from 'react'

/** Concepts the learner marked "다 읽었어요", kept in this browser only. */
const key = 'nclex-concept-read'
const event = 'nclex-concept-read-change'
let cache: { raw: string | null; set: ReadonlySet<string> } = { raw: null, set: new Set() }

function read(): ReadonlySet<string> {
  let raw: string | null = null
  try { raw = localStorage.getItem(key) } catch { /* storage blocked */ }
  if (raw !== cache.raw) {
    let ids: unknown = []
    try { ids = JSON.parse(raw ?? '[]') } catch { ids = [] }
    cache = { raw, set: new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []) }
  }
  return cache.set
}

function subscribe(notify: () => void) {
  window.addEventListener('storage', notify)
  window.addEventListener(event, notify)
  return () => { window.removeEventListener('storage', notify); window.removeEventListener(event, notify) }
}

export function useConceptRead() {
  return useSyncExternalStore(subscribe, read, () => cache.set)
}

export function setConceptRead(id: string, done: boolean) {
  const next = new Set(read())
  if (done) next.add(id)
  else next.delete(id)
  try { localStorage.setItem(key, JSON.stringify([...next])) } catch { /* storage blocked */ }
  window.dispatchEvent(new Event(event))
}
