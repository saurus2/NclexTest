import type { Attempt, Bookmark, StudySession } from './models'

export interface BackupData {
  sessions: StudySession[]
  attempts: Attempt[]
  bookmarks: Bookmark[]
  notes: unknown
  vocab: unknown
  helpUsed: unknown
  /** Records left out because they did not look like this app's data. */
  skipped: number
}

const isString = (value: unknown): value is string => typeof value === 'string' && value.length > 0
const isTime = (value: unknown) => isString(value) && Number.isFinite(Date.parse(value))

function isSession(value: unknown): value is StudySession {
  const session = value as Partial<StudySession> | null
  return !!session && isString(session.id) && Number.isSafeInteger(session.version) && isString(session.bankVersion)
    && ['active', 'completed', 'abandoned'].includes(session.status as string) && Array.isArray(session.items)
    && session.items.every((item) => !!item && isString(item.id) && isString(item.questionId) && Array.isArray(item.optionOrder) && Array.isArray(item.draftOptionIds))
    && isString(session.currentItemId) && isTime(session.createdAt)
}

function isAttempt(value: unknown): value is Attempt {
  const attempt = value as Partial<Attempt> | null
  return !!attempt && isString(attempt.sessionId) && isString(attempt.itemId) && isString(attempt.questionId)
    && Number.isSafeInteger(attempt.questionRevision) && Array.isArray(attempt.selectedOptionIds)
    && (attempt.outcome === 'correct' || attempt.outcome === 'incorrect') && isTime(attempt.submittedAt)
    && (attempt.scoringRuleVersion === 1 || attempt.scoringRuleVersion === 2)
}

function isBookmark(value: unknown): value is Bookmark {
  const bookmark = value as Partial<Bookmark> | null
  return !!bookmark && isString(bookmark.questionId) && isTime(bookmark.createdAt)
}

/** Reads a file made by "기록 내보내기"; throws a Korean message if it is not one. */
export function parseBackup(json: unknown): BackupData {
  const file = json as Record<string, unknown> | null
  if (!file || file.app !== 'nclex-test-study') throw new Error('이 앱에서 내보낸 기록 파일이 아니에요.')
  const list = (value: unknown) => Array.isArray(value) ? value : []
  const sessions = list(file.sessions)
  const attempts = list(file.attempts)
  const bookmarks = list(file.bookmarks)
  const data = {
    sessions: sessions.filter(isSession),
    attempts: attempts.filter(isAttempt),
    bookmarks: bookmarks.filter(isBookmark),
    notes: file.notes ?? {},
    vocab: file.vocab ?? {},
    helpUsed: file.helpUsed ?? {},
  }
  return { ...data, skipped: sessions.length + attempts.length + bookmarks.length - data.sessions.length - data.attempts.length - data.bookmarks.length }
}
