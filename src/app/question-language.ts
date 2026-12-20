import { useSyncExternalStore } from 'react'
import type { QuestionLanguage } from '../content/translations'

const storageKey = 'nclex-question-language'
const listeners = new Set<() => void>()

function read(): QuestionLanguage {
  try {
    return localStorage.getItem(storageKey) === 'en' ? 'en' : 'ko'
  } catch {
    return 'ko'
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => { if (event.key === storageKey) listener() }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function setQuestionLanguage(language: QuestionLanguage) {
  try {
    localStorage.setItem(storageKey, language)
    fallback = undefined
  } catch {
    // Storage may be blocked; the choice then lasts only until reload.
    fallback = language
  }
  listeners.forEach((listener) => listener())
}

let fallback: QuestionLanguage | undefined

export function useQuestionLanguage(): [QuestionLanguage, (language: QuestionLanguage) => void] {
  const language = useSyncExternalStore(subscribe, () => fallback ?? read(), () => 'ko' as const)
  return [language, setQuestionLanguage]
}
