import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { publishedConcepts } from '../content/published-concepts'
import { latestIncorrectIds } from '../domain/catalog'
import type { Attempt, Bookmark, PracticeQuestion, StudySession } from '../domain/models'
import {
  advanceStudySession,
  attemptScore,
  correctOptionIds,
  scoreSelection,
  excludeChangedItems,
  gradeCurrentItem,
  skipCurrentItem,
  updateDraft,
} from '../domain/study'
import { localizeQuestion } from '../content/translations'
import { QuizView, ResultsView } from '../features/study-views'
import { useQuestionLanguage } from './question-language'
import { StorageError, studyRepository } from '../storage/studyRepository'
import { SessionStartDialog, useSessionStart } from './session-start'
import { summarizeQuestion } from './study-bank'
import type { StudyBank } from './study-bank'
import { errorMessage, Notice, Screen } from './study-screen'

type StudyRecord = { session: StudySession; attempts: Attempt[] }
type Action = () => Promise<void>
type SessionView = 'quiz' | 'results'

const conceptsById = new Map(publishedConcepts.map((concept) => [concept.id, concept]))

async function readCurrentSession(id: string, questions: readonly PracticeQuestion[]) {
  const record = await studyRepository.readSession(id)
  if (!record) return null

  const updated = excludeChangedItems(record.session, questions)
  if (updated === record.session) return record

  try {
    const session = await studyRepository.saveSession(updated, record.session.version)
    return { ...record, session }
  } catch (reason) {
    if (!(reason instanceof StorageError) || reason.code !== 'conflict') throw reason
    // Another tab wrote this session while it was being reconciled.
    const latest = await studyRepository.readSession(id)
    if (latest && excludeChangedItems(latest.session, questions) !== latest.session) throw reason
    return latest
  }
}

function SessionResults({ bank, record }: { bank: StudyBank; record: StudyRecord }) {
  const navigate = useNavigate()
  const { session, attempts } = record
  const start = useSessionStart(bank.bankVersion)
  const [reattemptIds, setReattemptIds] = useState<string[]>([])
  const [error, setError] = useState<string>()

  useEffect(() => {
    const wrong = new Map(attempts
      .filter(({ outcome }) => outcome === 'incorrect')
      .map(({ questionId, questionRevision }) => [questionId, questionRevision]))
    const current = bank.questions.filter(({ id, revision }) => wrong.get(id) === revision)
    let mounted = true
    if (current.length) {
      studyRepository.getLatestAttempts(current).then(
        (latest) => { if (mounted) setReattemptIds([...latestIncorrectIds(latest)]) },
        (reason: unknown) => { if (mounted) setError(errorMessage(reason)) },
      )
    }
    return () => { mounted = false }
  }, [attempts, bank])

  const [language] = useQuestionLanguage()
  const correct = attempts.filter((attempt) => attempt.outcome === 'correct').length
  const questionFor = (attempt: Attempt) => bank.questions.find(({ id, revision }) =>
    id === attempt.questionId && revision === attempt.questionRevision,
  )
  const scores = attempts.map((attempt) => attemptScore(attempt, questionFor(attempt)))
  const points = scores.reduce((sum, score) => ({ earned: sum.earned + score.points, max: sum.max + score.maxPoints }), { earned: 0, max: 0 })
  const partial = scores.filter((score) => score.points > 0 && score.points < score.maxPoints).length
  const skipped = session.items.filter(({ state }) => state === 'skipped' || state === 'pending').length
  const excluded = session.items.filter(({ state }) => state === 'unavailable').length
  const attemptsByItem = new Map(attempts.map((attempt) => [attempt.itemId, attempt]))
  const items = session.items.flatMap(({ id }) => {
    const attempt = attemptsByItem.get(id)
    if (!attempt) return []

    const original = questionFor(attempt)
    const question = original && localizeQuestion(original, language)
    const score = attemptScore(attempt, original)
    return [{
      id,
      prompt: question?.stem ?? '이전 버전의 문항',
      correct: attempt.outcome === 'correct',
      points: score.points,
      maxPoints: score.maxPoints,
      language: question?.lang,
      rationale: question?.explanation,
      concept: question && conceptsById.get(question.topicIds[0]),
    }]
  })

  return (
    <Screen view="results">
      <ResultsView
        total={session.items.length}
        correct={correct}
        incorrect={attempts.length - correct}
        points={points}
        partial={partial}
        skipped={skipped}
        excluded={excluded}
        items={items}
        reattemptIds={reattemptIds}
        onReattempt={(ids) => {
          const selected = new Set(ids)
          void start.start(bank.questions.filter(({ id }) => selected.has(id)))
        }}
        busy={start.busy}
        error={error ?? (start.confirmation ? undefined : start.error)}
        onBank={() => navigate('/')}
      />
      <SessionStartDialog start={start} />
    </Screen>
  )
}

function SessionPage({ bank, view, sessionId }: { bank: StudyBank; view: SessionView; sessionId: string }) {
  const navigate = useNavigate()
  const [record, setRecord] = useState<StudyRecord | null>()
  const [language, setLanguage] = useQuestionLanguage()
  const [loadVersion, setLoadVersion] = useState(0)
  const [loadError, setLoadError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [retry, setRetry] = useState<Action>()
  const [unsavedDraft, setUnsavedDraft] = useState<{ itemId: string; ids: string[] }>()
  const [bookmarks, setBookmarks] = useState<Bookmark[]>()
  const [bookmarkBusy, setBookmarkBusy] = useState(false)
  const [bookmarkError, setBookmarkError] = useState<string>()
  const [bookmarkLoadVersion, setBookmarkLoadVersion] = useState(0)
  const locked = useRef(false)
  const bookmarkLocked = useRef(false)

  useEffect(() => {
    let current = true
    readCurrentSession(sessionId, bank.questions).then(
      (value) => { if (current) setRecord(value) },
      (reason: unknown) => { if (current) setLoadError(errorMessage(reason)) },
    )
    return () => { current = false }
  }, [sessionId, bank, loadVersion])

  useEffect(() => {
    if (view !== 'quiz') return
    let current = true
    studyRepository.listBookmarks().then(
      (value) => { if (current) setBookmarks(value) },
      (reason: unknown) => { if (current) setBookmarkError(errorMessage(reason)) },
    )
    return () => { current = false }
  }, [view, bookmarkLoadVersion])

  function retryLoad() {
    setLoadError(undefined)
    setError(undefined)
    setRecord(undefined)
    setLoadVersion((version) => version + 1)
  }

  async function run(action: Action) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError(undefined)
    setRetry(undefined)
    try {
      await action()
    } catch (reason) {
      setError(errorMessage(reason))
      if (reason instanceof StorageError && reason.code === 'conflict') {
        setUnsavedDraft(undefined)
        try {
          setRecord(await readCurrentSession(sessionId, bank.questions))
        } catch (loadReason) {
          setLoadError(errorMessage(loadReason))
        }
      } else {
        setRetry(() => action)
      }
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  async function toggleBookmark(questionId: string, bookmarked: boolean) {
    if (bookmarkLocked.current) return
    bookmarkLocked.current = true
    setBookmarkBusy(true)
    setBookmarkError(undefined)
    try {
      const added = await studyRepository.setBookmark(questionId, !bookmarked)
      setBookmarks((value) => {
        const remaining = (value ?? []).filter((bookmark) => bookmark.questionId !== questionId)
        return added ? [...remaining, added] : remaining
      })
    } catch (reason) {
      setBookmarkError(errorMessage(reason))
    } finally {
      bookmarkLocked.current = false
      setBookmarkBusy(false)
    }
  }

  const toBank = () => navigate('/')
  if (loadError) {
    return <Screen view={view}><Notice onRetry={retryLoad} onBank={toBank}>{loadError}</Notice></Screen>
  }
  if (record === undefined) {
    return <Screen view={view}><Notice>학습 기록을 불러오고 있어요.</Notice></Screen>
  }
  if (record === null) {
    return <Screen view={view}><Notice onBank={toBank}>이 브라우저에는 해당 세션의 기록이 없어요.</Notice></Screen>
  }

  const { session, attempts } = record
  if (session.status !== 'active') {
    return view === 'quiz'
      ? <Navigate replace to={`/results/${session.id}`} />
      : <SessionResults bank={bank} record={record} />
  }

  if (view === 'results') {
    return (
      <Screen view={view}>
        <Notice onBank={toBank}>아직 진행 중인 학습이에요.</Notice>
        <div className="study-status study-status--action">
          <button type="button" onClick={() => navigate(`/quiz/${session.id}`)}>이어서 풀기</button>
        </div>
      </Screen>
    )
  }

  async function saveProgress(changed: StudySession) {
    const saved = await studyRepository.saveSession(changed, session.version)
    setRecord({ session: saved, attempts })
    setUnsavedDraft(undefined)
    if (saved.status === 'completed') navigate(`/results/${saved.id}`)
  }

  const position = session.items.findIndex((item) => item.id === session.currentItemId)
  const item = session.items[position]
  const entry = item && bank.catalog.find(({ question }) =>
    question.id === item.questionId && question.revision === item.questionRevision,
  )
  const attempt = attempts.find((saved) => saved.itemId === item?.id)
  const excluded = session.items.filter(({ state }) => state === 'unavailable').length
  const notice = excluded ? `개정되었거나 빠진 미제출 문항 ${excluded}개를 제외했어요.` : undefined
  const retryNotice = retry && !busy && (
    <Notice onRetry={() => { void run(retry) }}>저장 작업을 다시 시도할 수 있어요.</Notice>
  )

  if (!item || !entry) {
    return (
      <Screen view={view}>
        <Notice onBank={toBank}>현재 은행에서 저장된 문항 버전을 찾을 수 없어요.</Notice>
        {attempt && (
          <div className="study-status study-status--action">
            <p>{attempt.outcome === 'correct' ? '제출 당시 정답' : '제출 당시 오답'}</p>
            <button type="button" disabled={busy} onClick={() => {
              void run(() => saveProgress(advanceStudySession(session)))
            }}>계속하기</button>
          </div>
        )}
        {error && <p className="study-status" role="alert">{error}</p>}
        {retryNotice}
      </Screen>
    )
  }

  const { question } = entry
  const shown = localizeQuestion(question, language)
  const unsaved = unsavedDraft?.itemId === item.id ? unsavedDraft.ids : undefined
  const options = item.optionOrder
    .map((id) => shown.options.find((option) => option.id === id))
    .filter((option) => option !== undefined)
  if (options.length !== item.optionOrder.length) {
    return <Screen view={view}><Notice onBank={toBank}>저장된 보기 순서를 불러올 수 없어요.</Notice></Screen>
  }

  const bookmarked = bookmarks?.some(({ questionId }) => questionId === item.questionId) ?? false
  return (
    <Screen view={view}>
      <QuizView
        question={{ ...summarizeQuestion(bank, entry, language), options }}
        language={language}
        onLanguage={setLanguage}
        position={position + 1}
        total={session.items.length}
        selectedIds={attempt?.selectedOptionIds ?? unsaved ?? item.draftOptionIds}
        feedback={attempt && {
          correct: attempt.outcome === 'correct',
          correctOptionIds: correctOptionIds(question),
          rationale: shown.explanation,
          score: scoreSelection(question, attempt.selectedOptionIds),
          concept: conceptsById.get(question.topicIds[0]),
        }}
        busy={busy}
        error={error ?? bookmarkError}
        notice={notice}
        submitDisabled={unsaved !== undefined}
        bookmarked={bookmarked}
        bookmarkBusy={bookmarkBusy || !bookmarks}
        onToggleBookmark={() => { void toggleBookmark(item.questionId, bookmarked) }}
        onSelect={(ids) => {
          if (locked.current) return
          setUnsavedDraft({ itemId: item.id, ids })
          void run(() => saveProgress(updateDraft(session, item, ids)))
        }}
        onSubmit={() => {
          if (unsaved !== undefined) return
          void run(async () => {
            const graded = gradeCurrentItem(session, item, question)
            const saved = await studyRepository.submitAttempt(graded.session, graded.attempt, session.version)
            if (saved.kind === 'existing') {
              setRecord(await readCurrentSession(session.id, bank.questions))
            } else {
              setRecord({ session: saved.session, attempts: [...attempts, saved.attempt] })
            }
          })
        }}
        onSkip={() => { void run(() => saveProgress(skipCurrentItem(session, item))) }}
        onNext={() => { void run(() => saveProgress(advanceStudySession(session))) }}
      />
      {retryNotice}
      {bookmarkError && !bookmarks && (
        <Notice onRetry={() => {
          setBookmarkError(undefined)
          setBookmarkLoadVersion((version) => version + 1)
        }}>북마크를 다시 불러올 수 있어요.</Notice>
      )}
    </Screen>
  )
}

export function SessionRoute({ bank, view }: { bank: StudyBank; view: SessionView }) {
  const { sessionId } = useParams()
  return sessionId ? <SessionPage key={sessionId} bank={bank} view={view} sessionId={sessionId} /> : null
}
