import type { Attempt, Bookmark, SessionItem, StudySession } from '../domain/models'

const databaseName = 'nclex-test-study'
// Keep existing browser databases openable across app versions.
const databaseVersion = 3
const attemptRevisionIndex = 'by-question-revision-time'

type StorageErrorCode = 'conflict' | 'unavailable' | 'blocked' | 'transaction' | 'corrupt'

export class StorageError extends Error {
  readonly code: StorageErrorCode

  constructor(code: StorageErrorCode, message: string, cause?: unknown) {
    super(message, { cause })
    this.name = 'StorageError'
    this.code = code
  }
}

const activeSessionKey = 'active-session'

type CreateResult = { kind: 'created' | 'existing'; session: StudySession }
type SubmitResult = { kind: 'saved' | 'existing'; session: StudySession; attempt: Attempt }
type SessionVersion = Pick<StudySession, 'id' | 'version'>
type QuestionVersion = { id: string; revision: number }

export interface StudyRepository {
  getActiveSession(): Promise<StudySession | null>
  readSession(id: string): Promise<{ session: StudySession; attempts: Attempt[] } | null>
  createSession(session: StudySession, replace?: SessionVersion): Promise<CreateResult>
  saveSession(session: StudySession, expectedVersion: number): Promise<StudySession>
  submitAttempt(
    session: StudySession,
    attempt: Attempt,
    expectedVersion: number,
  ): Promise<SubmitResult>
  getLatestAttempts(questions: readonly QuestionVersion[]): Promise<Attempt[]>
  listMockSessions(): Promise<{ session: StudySession; attempts: Attempt[] }[]>
  /** Every saved attempt and session, for analytics and the backup file. */
  listStudyHistory(): Promise<{ sessions: StudySession[]; attempts: Attempt[] }>
  finishMockSession(session: StudySession, attempts: readonly Attempt[], expectedVersion: number): Promise<StudySession>
  listBookmarks(): Promise<Bookmark[]>
  setBookmark(questionId: string, bookmarked: boolean): Promise<Bookmark | null>
  /** Adds records from a backup that are not here yet; nothing already stored is changed. */
  importRecords(data: { sessions: StudySession[]; attempts: Attempt[]; bookmarks: Bookmark[] }): Promise<{ sessions: number; attempts: number; bookmarks: number }>
}

let databasePromise: Promise<IDBDatabase> | undefined

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise

  const pending = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, databaseVersion)
    let blocked = false
    request.onupgradeneeded = ({ oldVersion }) => {
      const database = request.result
      if (oldVersion < 1) {
        database.createObjectStore('sessions', { keyPath: 'id' })
        const attempts = database.createObjectStore('attempts', {
          keyPath: ['sessionId', 'itemId'],
        })
        attempts.createIndex('by-session', 'sessionId')
        database.createObjectStore('metadata')
      }
      if (oldVersion < 2) {
        database.createObjectStore('bookmarks', { keyPath: 'questionId' })
        request.transaction!.objectStore('attempts').createIndex(attemptRevisionIndex, [
          'questionId', 'questionRevision', 'submittedAt', 'sessionId', 'itemId',
        ])
      }
    }
    request.onblocked = () => {
      blocked = true
      reject(new StorageError('blocked', '다른 탭에서 저장소를 사용하고 있어요. 다른 탭을 닫은 뒤 다시 시도해 주세요.'))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      if (blocked) {
        database.close()
        return
      }
      const resetConnection = () => {
        database.close()
        databasePromise = undefined
      }
      database.onversionchange = resetConnection
      database.onclose = resetConnection
      resolve(database)
    }
  })

  databasePromise = pending.catch((error: unknown) => {
    databasePromise = undefined
    if (error instanceof StorageError) throw error
    throw new StorageError('unavailable', '학습 저장소를 열 수 없어요.', error)
  })
  return databasePromise
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function inTransaction<T>(
  stores: string[],
  mode: IDBTransactionMode,
  run: (transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  const database = await openDatabase()
  try {
    const transaction = database.transaction(stores, mode)
    const completed = new Promise<boolean>((resolve) => {
      transaction.oncomplete = () => resolve(true)
      transaction.onabort = () => resolve(false)
    })
    let value: T
    try {
      value = await run(transaction)
    } catch (error) {
      // Failed requests may already have aborted the transaction.
      try {
        transaction.abort()
      } catch (abortError) {
        if (!(abortError instanceof DOMException && abortError.name === 'InvalidStateError')) {
          throw abortError
        }
      }
      await completed
      throw error
    }
    if (!(await completed)) throw transaction.error
    return value
  } catch (error) {
    if (error instanceof StorageError) throw error
    const message = mode === 'readwrite'
      ? '학습 기록을 저장하지 못했어요. 다시 시도해 주세요.'
      : '학습 기록을 불러오지 못했어요. 다시 시도해 주세요.'
    throw new StorageError('transaction', message, error)
  }
}

async function readStoredSession(transaction: IDBTransaction, id: string): Promise<StudySession | null> {
  const value: StudySession | null | undefined = await requestResult(
    transaction.objectStore('sessions').get(id),
  )
  if (value === undefined) return null
  if (
    !value ||
    value.id !== id ||
    !Number.isSafeInteger(value.version) ||
    value.version < 0 ||
    !Array.isArray(value.items) ||
    !['active', 'completed', 'abandoned'].includes(value.status)
  ) {
    throw new StorageError('corrupt', '저장된 세션을 읽을 수 없어요.')
  }
  return value
}

async function readActiveSession(transaction: IDBTransaction): Promise<StudySession | null> {
  const id: unknown = await requestResult(
    transaction.objectStore('metadata').get(activeSessionKey),
  )
  if (id === undefined) return null
  if (typeof id === 'string') {
    const session = await readStoredSession(transaction, id)
    if (session?.status === 'active') return session
  }
  throw new StorageError('corrupt', '저장된 진행 중 세션을 읽을 수 없어요.')
}

function conflict(): StorageError {
  return new StorageError('conflict', '세션이 변경됐어요. 최신 기록을 다시 불러와 주세요.')
}

function canUpdateItemState(
  item: SessionItem,
  next: SessionItem,
  currentItemId: string,
  attempt?: Attempt,
  expiring = false,
): boolean {
  if (item.id === attempt?.itemId) return item.state === 'pending' && next.state === 'graded'
  if (item.state === next.state) return true
  return !attempt && item.state === 'pending' && (
    next.state === 'unavailable' ||
    (next.state === 'skipped' && (item.id === currentItemId || expiring))
  )
}

async function writeActiveSession(
  transaction: IDBTransaction,
  session: StudySession,
  expectedVersion: number,
  attempt?: Attempt,
): Promise<StudySession> {
  const current = await readActiveSession(transaction)
  if (current?.id !== session.id || current.version !== expectedVersion) throw conflict()
  // A timed-out mock exam closes every unanswered item at once.
  const expiring = current.mode === 'mock' && session.mode === 'mock' && session.status === 'completed'
  if (
    current.bankVersion !== session.bankVersion ||
    current.createdAt !== session.createdAt ||
    current.items.length !== session.items.length ||
    current.items.some((item, index) => {
      const next = session.items[index]
      return (
        !next ||
        item.id !== next.id ||
        item.questionId !== next.questionId ||
        item.questionRevision !== next.questionRevision ||
        item.optionOrder.length !== next.optionOrder.length ||
        item.optionOrder.some((optionId, optionIndex) => optionId !== next.optionOrder[optionIndex]) ||
        !canUpdateItemState(item, next, current.currentItemId, attempt, expiring)
      )
    })
  ) throw conflict()

  if (attempt && current.currentItemId !== attempt.itemId) throw conflict()

  const updated: StudySession = { ...session, version: current.version + 1 }
  await requestResult(transaction.objectStore('sessions').put(updated))
  if (updated.status !== 'active') {
    await requestResult(transaction.objectStore('metadata').delete(activeSessionKey))
  }
  return updated
}

async function readLatestAttempt(
  index: IDBIndex,
  question: QuestionVersion,
): Promise<Attempt | null> {
  // Existing keys continue with a string timestamp. An array sorts after strings.
  const prefix = [question.id, question.revision]
  const range = IDBKeyRange.bound(prefix, [...prefix, []])
  const cursor = await requestResult(index.openCursor(range, 'prev'))
  return cursor ? cursor.value as Attempt : null
}

export const studyRepository: StudyRepository = {
  getActiveSession() {
    return inTransaction(['sessions', 'metadata'], 'readonly', readActiveSession)
  },

  readSession(id) {
    return inTransaction(['sessions', 'attempts'], 'readonly', async (transaction) => {
      const session = await readStoredSession(transaction, id)
      if (!session) return null

      const index = transaction.objectStore('attempts').index('by-session')
      const attempts: Attempt[] = await requestResult(index.getAll(id))
      return { session, attempts }
    })
  },

  createSession(session, replace) {
    return inTransaction(['sessions', 'metadata'], 'readwrite', async (transaction) => {
      const active = await readActiveSession(transaction)
      if (active && !replace) return { kind: 'existing', session: active }
      if (session.status !== 'active') throw conflict()

      const sessions = transaction.objectStore('sessions')
      if (replace) {
        if (active?.id !== replace.id || active.version !== replace.version) throw conflict()
        const abandoned: StudySession = {
          ...active,
          status: 'abandoned',
          version: active.version + 1,
          endedAt: new Date().toISOString(),
        }
        await requestResult(sessions.put(abandoned))
      }
      await requestResult(sessions.add(session))
      await requestResult(transaction.objectStore('metadata').put(session.id, activeSessionKey))
      return { kind: 'created', session }
    })
  },

  saveSession(session, expectedVersion) {
    return inTransaction(['sessions', 'metadata'], 'readwrite', (transaction) =>
      writeActiveSession(transaction, session, expectedVersion),
    )
  },

  submitAttempt(session, attempt, expectedVersion) {
    return inTransaction(['sessions', 'attempts', 'metadata'], 'readwrite', async (transaction) => {
      if (attempt.sessionId !== session.id) throw conflict()
      const attempts = transaction.objectStore('attempts')
      const existing: Attempt | undefined = await requestResult(
        attempts.get([attempt.sessionId, attempt.itemId]),
      )
      if (existing) {
        const savedSession = await readStoredSession(transaction, attempt.sessionId)
        if (!savedSession) throw new StorageError('corrupt', '채점 기록의 세션을 찾을 수 없어요.')
        return { kind: 'existing', session: savedSession, attempt: existing }
      }

      const item = session.items.find(({ id }) => id === attempt.itemId)
      if (
        !item ||
        item.questionId !== attempt.questionId ||
        item.questionRevision !== attempt.questionRevision
      ) throw conflict()

      const updated = await writeActiveSession(transaction, session, expectedVersion, attempt)
      const latest = await readLatestAttempt(attempts.index(attemptRevisionIndex), {
        id: attempt.questionId,
        revision: attempt.questionRevision,
      })
      // Keep attempts for each revision in commit order when timestamps overlap.
      const savedAttempt = latest && Number.isFinite(Date.parse(latest.submittedAt)) && latest.submittedAt >= attempt.submittedAt
        ? { ...attempt, submittedAt: new Date(Date.parse(latest.submittedAt) + 1).toISOString() }
        : attempt
      await requestResult(attempts.add(savedAttempt))
      return { kind: 'saved', session: updated, attempt: savedAttempt }
    })
  },

  getLatestAttempts(questions) {
    return inTransaction(['attempts'], 'readonly', async (transaction) => {
      const index = transaction.objectStore('attempts').index(attemptRevisionIndex)
      const unique = new Map(questions.map((question) => [
        JSON.stringify([question.id, question.revision]), question,
      ]))
      const latest = await Promise.all(
        [...unique.values()].map((question) => readLatestAttempt(index, question)),
      )
      return latest.filter((attempt) => attempt !== null)
    })
  },

  finishMockSession(session, attempts, expectedVersion) {
    return inTransaction(['sessions', 'attempts', 'metadata'], 'readwrite', async (transaction) => {
      const current = await readActiveSession(transaction)
      if (
        current?.id !== session.id ||
        current.version !== expectedVersion ||
        current.mode !== 'mock' ||
        session.status !== 'completed'
      ) throw conflict()
      const byItem = new Map(attempts.map((attempt) => [attempt.itemId, attempt]))
      if (
        attempts.some(({ sessionId }) => sessionId !== session.id) ||
        current.items.length !== session.items.length ||
        current.items.some((item, index) => {
          const next = session.items[index]
          const attempt = byItem.get(item.id)
          if (!next || next.id !== item.id || next.questionId !== item.questionId || next.questionRevision !== item.questionRevision) return true
          if (attempt && (item.state !== 'pending' || next.state !== 'graded' || attempt.questionId !== item.questionId)) return true
          return !attempt && item.state !== next.state && !(item.state === 'pending' && next.state === 'skipped')
        })
      ) throw conflict()

      const updated: StudySession = { ...session, version: current.version + 1 }
      await requestResult(transaction.objectStore('sessions').put(updated))
      await requestResult(transaction.objectStore('metadata').delete(activeSessionKey))
      const store = transaction.objectStore('attempts')
      for (const attempt of attempts) {
        const latest = await readLatestAttempt(store.index(attemptRevisionIndex), { id: attempt.questionId, revision: attempt.questionRevision })
        const saved = latest && Number.isFinite(Date.parse(latest.submittedAt)) && latest.submittedAt >= attempt.submittedAt
          ? { ...attempt, submittedAt: new Date(Date.parse(latest.submittedAt) + 1).toISOString() }
          : attempt
        await requestResult(store.add(saved))
      }
      return updated
    })
  },

  listMockSessions() {
    return inTransaction(['sessions', 'attempts'], 'readonly', async (transaction) => {
      const sessions: StudySession[] = await requestResult(transaction.objectStore('sessions').getAll())
      const index = transaction.objectStore('attempts').index('by-session')
      const mocks = sessions.filter((session) => session.mode === 'mock' && session.status === 'completed')
      return Promise.all(mocks.map(async (session) => ({
        session,
        attempts: await requestResult(index.getAll(session.id)) as Attempt[],
      })))
    })
  },

  listStudyHistory() {
    return inTransaction(['sessions', 'attempts'], 'readonly', async (transaction) => ({
      sessions: await requestResult(transaction.objectStore('sessions').getAll()) as StudySession[],
      attempts: await requestResult(transaction.objectStore('attempts').getAll()) as Attempt[],
    }))
  },

  listBookmarks() {
    return inTransaction(['bookmarks'], 'readonly', (transaction) =>
      requestResult(transaction.objectStore('bookmarks').getAll()),
    )
  },

  setBookmark(questionId, bookmarked) {
    return inTransaction(['bookmarks'], 'readwrite', async (transaction) => {
      const bookmarks = transaction.objectStore('bookmarks')
      if (!bookmarked) {
        await requestResult(bookmarks.delete(questionId))
        return null
      }
      const existing: Bookmark | undefined = await requestResult(bookmarks.get(questionId))
      if (existing) return existing

      const bookmark: Bookmark = { questionId, createdAt: new Date().toISOString() }
      await requestResult(bookmarks.add(bookmark))
      return bookmark
    })
  },

  importRecords({ sessions, attempts, bookmarks }) {
    return inTransaction(['sessions', 'attempts', 'bookmarks'], 'readwrite', async (transaction) => {
      const added = { sessions: 0, attempts: 0, bookmarks: 0 }
      const sessionStore = transaction.objectStore('sessions')
      for (const session of sessions) {
        if (await requestResult(sessionStore.getKey(session.id)) !== undefined) continue
        // An unfinished session from another device must not become this device's active session.
        await requestResult(sessionStore.add(session.status === 'active' ? { ...session, status: 'abandoned', endedAt: session.endedAt ?? new Date().toISOString() } : session))
        added.sessions += 1
      }
      const attemptStore = transaction.objectStore('attempts')
      for (const attempt of attempts) {
        if (await requestResult(attemptStore.getKey([attempt.sessionId, attempt.itemId])) !== undefined) continue
        await requestResult(attemptStore.add(attempt))
        added.attempts += 1
      }
      const bookmarkStore = transaction.objectStore('bookmarks')
      for (const bookmark of bookmarks) {
        if (await requestResult(bookmarkStore.getKey(bookmark.questionId)) !== undefined) continue
        await requestResult(bookmarkStore.add(bookmark))
        added.bookmarks += 1
      }
      return added
    })
  },
}
