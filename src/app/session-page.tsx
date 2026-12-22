import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { publishedConcepts } from '../content/published-concepts'
import { latestIncorrectIds } from '../domain/catalog'
import type { Attempt, Bookmark, MockSettings, PracticeQuestion, StudySession } from '../domain/models'
import { expireMockSession, formatClock, steadyClock, goToItem, gradeMockAnswers, mockFormats, percentOf, readiness, remainingMs, reviewCounts, scoreBy, toggleFlag } from '../domain/mock'
import { ScoreRing } from '../features/charts'
import '../styles/stats.css'
import { clientNeedLabels, difficultyLabels } from '../domain/question-labels'
import { weakAreaQuestions } from '../domain/weak-areas'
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
import { helpKey, markHelpUsed, useHelpUsed } from '../storage/help-used'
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

function MockTimer({ settings, onExpire, position, total }: { settings: MockSettings; onExpire: () => void; position?: number; total?: number }) {
  // The device clock can be moved; count elapsed time with a steady clock instead.
  const [clock] = useState(() => steadyClock(settings.startedAt, typeof localStorage === 'undefined' ? undefined : localStorage))
  const [now, setNow] = useState(clock)
  const expire = useRef(onExpire)
  const left = remainingMs(settings, now)
  useEffect(() => { expire.current = onExpire })
  useEffect(() => {
    const timer = window.setInterval(() => setNow(clock()), 1000)
    return () => window.clearInterval(timer)
  }, [clock])
  const fired = useRef(0)
  // Fire once when time runs out; retry only if the first try has not finished the exam after a while.
  useEffect(() => {
    if (left > 0 || now - fired.current < 5000) return
    fired.current = now
    expire.current()
  }, [left, now])
  const warning = left === 0 ? '시간이 끝났어요. 고른 답으로 채점해요.' : left <= 60_000 ? '1분 남았어요.' : left <= 5 * 60_000 ? '5분 남았어요.' : ''
  return (
    <div className={`study-mock-timer${left < 5 * 60_000 ? ' urgent' : ''}`}>
      <span className="study-mock-timer-label">{mockFormats[settings.format].label}{position && total ? <> · <b>{position}</b>/{total}</> : null}</span>
      {position && total ? <span className="study-mock-timer-line" aria-hidden="true"><span style={{ width: `${position / total * 100}%` }} /></span> : null}
      <strong role="timer" aria-label="남은 시간">{left < 5 * 60_000 && <span aria-hidden="true">⏰ </span>}{formatClock(left)}</strong>
      <span className="study-visually-hidden" aria-live="polite">{warning}</span>
    </div>
  )
}

function MockNavigator({ session, onGo, busy }: { session: StudySession; onGo: (itemId: string) => void; busy: boolean }) {
  return (
    <ol className="study-mock-grid" aria-label="문항 목록">
      {session.items.map((item, index) => item.state !== 'unavailable' && (
        <li key={item.id}>
          <button
            type="button"
            className={`${item.draftOptionIds.length ? 'answered' : ''}${item.flagged ? ' flagged' : ''}`}
            aria-current={item.id === session.currentItemId ? 'step' : undefined}
            aria-label={`${index + 1}번${item.draftOptionIds.length ? ' 답함' : ' 안 함'}${item.flagged ? ' 표시함' : ''}`}
            onClick={() => onGo(item.id)}
            disabled={busy}
          >
            <span>{index + 1}</span>
            <span className="study-mock-cell-icons" aria-hidden="true">{item.draftOptionIds.length ? '✓' : ''}{item.flagged ? '⚑' : ''}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}

function NavigatorLegend() {
  return (
    <p className="study-mock-legend" aria-hidden="true">
      <span><i className="answered" />✓ 답함</span><span><i />안 함</span><span><i className="flagged" />⚑ 표시함</span>
    </p>
  )
}

function MockReview({ session, busy, onGo, onBack, onSubmit }: {
  session: StudySession
  busy: boolean
  onGo: (itemId: string) => void
  onBack: () => void
  onSubmit: () => void
}) {
  const counts = reviewCounts(session)
  const heading = useRef<HTMLHeadingElement>(null)
  const [confirming, setConfirming] = useState(false)
  useEffect(() => { heading.current?.focus() }, [])
  const open = session.items.filter(({ state }) => state !== 'unavailable')
  const firstUnanswered = open.find(({ draftOptionIds }) => !draftOptionIds.length)
  const firstFlagged = open.find(({ flagged }) => flagged)
  const left = counts.total - counts.answered
  return (
    <section className="study-mock-review" aria-labelledby="mock-review-heading">
      <h1 id="mock-review-heading" ref={heading} tabIndex={-1}>제출 전 검토</h1>
      <dl className="study-score-breakdown">
        <div><dt>답함</dt><dd>{counts.answered}</dd></div>
        <div><dt>안 함</dt><dd>{counts.total - counts.answered}</dd></div>
        <div><dt>표시함</dt><dd>{counts.flagged}</dd></div>
      </dl>
      {left > 0 && <p className="study-mock-left" role="status"><strong>{left}문항</strong>을 아직 풀지 않았어요. 답하지 않은 문항은 0점이에요.</p>}
      <div className="study-mock-shortcuts">
        {firstUnanswered && <button className="study-button study-button-secondary" type="button" disabled={busy} onClick={() => onGo(firstUnanswered.id)}>안 푼 문항으로</button>}
        {firstFlagged && <button className="study-button study-button-secondary" type="button" disabled={busy} onClick={() => onGo(firstFlagged.id)}>⚑ 표시한 문항으로</button>}
      </div>
      <p className="study-mock-disclaimer">번호를 누르면 그 문항으로 돌아가요. 제출하면 답을 바꿀 수 없어요.</p>
      <NavigatorLegend />
      <MockNavigator session={session} busy={busy} onGo={onGo} />
      {confirming && left > 0 && (
        <p className="study-mock-confirm" role="alert">안 푼 {left}문항은 0점 처리돼요. 정말 제출할까요?</p>
      )}
      <div className="study-actions study-mock-review-actions">
        <button className="study-button study-button-secondary" type="button" onClick={onBack} disabled={busy}>계속 풀기</button>
        <button className="study-button" type="button" disabled={busy} onClick={() => {
          if (left > 0 && !confirming) { setConfirming(true); return }
          onSubmit()
        }}>{confirming && left > 0 ? '그래도 최종 제출' : '최종 제출'} <span aria-hidden="true">→</span></button>
      </div>
    </section>
  )
}

/** Moves past an item that was answered before a reload interrupted the mock exam. */
function AutoAdvance({ onAdvance }: { onAdvance: () => void }) {
  const advance = useRef(onAdvance)
  useEffect(() => { advance.current() }, [])
  return <p className="study-status" role="status">다음 문항으로 넘어가는 중이에요.</p>
}

function MockSummary({ bank, record, onPractice, busy }: { bank: StudyBank; record: StudyRecord; onPractice: (questions: PracticeQuestion[]) => void; busy: boolean }) {
  const { session, attempts } = record
  const [tab, setTab] = useState<'need' | 'category' | 'level'>('need')
  const focusedReport = useRef(false)
  if (session.mode !== 'mock' || !session.mock) return null
  const categories = new Map(bank.categories.map(({ id, label }) => [id, label]))
  const topics = new Map(bank.practiceTopics.map((topic) => [topic.id, topic.categoryId]))
  const byCategory = scoreBy(session, attempts, bank.questions, (question) => {
    const key = topics.get(question.topicIds[0]) ?? 'other'
    return { key, label: categories.get(key) ?? '기타' }
  }).sort((left, right) => percentOf(left) - percentOf(right))
  const byNeed = scoreBy(session, attempts, bank.questions, (question) => ({
    key: question.clientNeed, label: clientNeedLabels[question.clientNeed],
  })).sort((left, right) => percentOf(left) - percentOf(right))
  const weakest = byNeed.filter(({ count }) => count >= 2).slice(0, 2)
  const missedHere = new Set(attempts.filter(({ outcome }) => outcome === 'incorrect').map(({ questionId }) => questionId))
  const byDifficulty = scoreBy(session, attempts, bank.questions, (question) => ({
    key: String(question.difficulty), label: difficultyLabels[question.difficulty],
  })).sort((left, right) => left.key.localeCompare(right.key))
  const total = byCategory.reduce((sum, group) => ({ earned: sum.earned + group.earned, max: sum.max + group.max }), { earned: 0, max: 0 })
  const answered = new Map(attempts.filter(({ sessionId }) => sessionId === session.id).map((attempt) => [attempt.itemId, attempt]))
  const scored = { correct: 0, partial: 0, unanswered: 0 }
  for (const item of session.items) {
    if (item.state === 'unavailable') continue
    const attempt = answered.get(item.id)
    const points = attempt ? attemptScore(attempt, bank.questions.find(({ id }) => id === attempt.questionId)).points : 0
    if (!attempt || !attempt.selectedOptionIds.length) scored.unanswered += 1
    else if (attempt.outcome === 'correct') scored.correct += 1
    else if (points > 0) scored.partial += 1
  }
  const percent = percentOf(total)
  const band = readiness(total.max ? total.earned / total.max * 100 : 0)
  const used = Math.min(
    Date.parse(session.endedAt ?? session.mock.startedAt) - Date.parse(session.mock.startedAt),
    session.mock.durationMinutes * 60_000,
  )

  const table = (title: string, groups: typeof byCategory) => (
    <section className="study-mock-breakdown" aria-label={title}>
      <h3>{title}</h3>
      <ul>
        {groups.map((group) => (
          <li key={group.key}>
            <span>{group.label}</span>
            <span className="study-mock-bar" aria-hidden="true"><span style={{ width: `${percentOf(group)}%` }} /></span>
            <strong>{percentOf(group)}%</strong>
            <small>{group.count}문항</small>
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <section className="study-mock-summary" aria-labelledby="mock-summary-heading">
      <h2 id="mock-summary-heading" tabIndex={-1} ref={(node) => { if (node && !focusedReport.current) { focusedReport.current = true; node.focus() } }}>모의고사 리포트 · {mockFormats[session.mock.format].label}</h2>
      <div className="study-mock-hero">
        <ScoreRing value={percent} label="부분점수 득점률" sub={`${total.earned}/${total.max}점`} tone={band.tone === 'ready' ? 'good' : band.tone === 'close' ? 'accent' : 'warn'} />
        <div className="study-mock-hero-text">
          <div className={`study-mock-readiness ${band.tone}`}>
            <strong>{band.label}</strong>
            <span>{scored.correct}문항 정답 · {scored.partial}문항 부분 정답 · {scored.unanswered}문항 미응답</span>
            <span>{formatClock(Math.max(0, used))} 사용 / {session.mock.durationMinutes}분</span>
          </div>
          <p className="study-mock-disclaimer">준비도는 이 앱이 정한 기준(75% 이상 준비됨, 65–74% 거의 준비됨)이며 합격 예측이 아닙니다. 미응답 문항은 0점으로 계산합니다.</p>
        </div>
      </div>
      {weakest.length > 0 && (
        <div className="study-mock-weak">
          <p>가장 약한 영역: <strong>{weakest.map(({ label, earned, max }) => `${label} ${percentOf({ earned, max })}%`).join(', ')}</strong></p>
          <button className="study-button" type="button" disabled={busy} onClick={() => {
            const needs = weakest.map(({ key }) => key)
            const pool = bank.practiceQuestions.filter(({ clientNeed }) => needs.includes(clientNeed))
            const missed = pool.filter(({ id }) => missedHere.has(id))
            const rest = weakAreaQuestions(pool.filter(({ id }) => !missedHere.has(id)), needs as PracticeQuestion['clientNeed'][], attempts, 20)
            onPractice([...missed, ...rest].slice(0, 20))
          }}>약한 영역 집중 연습 <span aria-hidden="true">→</span></button>
        </div>
      )}
      <div className="stats-tabs study-mock-tabs" role="radiogroup" aria-label="리포트 기준">
        {([['need', '출제 영역'], ['category', '분야'], ['level', '난이도']] as const).map(([id, label]) => (
          <label key={id} className={tab === id ? 'active' : undefined}>
            <input type="radio" name="mock-report-tab" checked={tab === id} onChange={() => setTab(id)} />{label}
          </label>
        ))}
      </div>
      {tab === 'need' && table('NCSBN 출제 영역별 득점률 (낮은 순)', byNeed)}
      {tab === 'category' && table('분야별 득점률 (낮은 순)', byCategory)}
      {tab === 'level' && table('난이도별 득점률', byDifficulty)}
      <p className="study-mock-more"><a href="#/stats">내 학습 분석</a>에서 지금까지 푼 모든 문제의 영역별 강약을 볼 수 있어요.</p>
    </section>
  )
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
  const helpUsed = useHelpUsed()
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
      helped: !!helpUsed[helpKey(session.id, id)],
      english: original && question?.lang === 'en' && original.lang === 'ko'
        ? { questionId: original.id, kind: 'explanation' as const, en: question.explanation, ko: original.explanation }
        : undefined,
    }]
  })

  return (
    <Screen view="results">
      <MockSummary bank={bank} record={record} busy={start.busy} onPractice={(questions) => { void start.start(questions) }} />
      <ResultsView
        mockReport={session.mode === 'mock'}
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
  const [reviewing, setReviewing] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const currentItemId = record?.session.currentItemId
  const onHelp = useCallback(() => { if (currentItemId) markHelpUsed(sessionId, currentItemId) }, [sessionId, currentItemId])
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
  const mock = session.mode === 'mock' ? session.mock : undefined
  const review = !!mock?.review
  async function finishReview() {
    const graded = gradeMockAnswers(session, bank.questions)
    const saved = await studyRepository.finishMockSession(graded.session, graded.attempts, session.version)
    setRecord({ session: saved, attempts: [...attempts, ...graded.attempts] })
    navigate(`/results/${saved.id}`)
  }
  const goTo = (itemId: string) => {
    setReviewing(false)
    if (itemId !== session.currentItemId) void run(() => saveProgress(goToItem(session, itemId)))
  }
  const timer: ReactNode = mock && (
    <MockTimer settings={mock} position={reviewing ? undefined : position + 1} total={reviewing ? undefined : session.items.length} onExpire={() => {
      // Review mode grades whatever has been answered; the linear mode closes unanswered items.
      void run(() => review ? finishReview() : saveProgress(expireMockSession(session)))
    }} />
  )
  if (review && reviewing) {
    return (
      <Screen view={view} focus={!!mock}>
        {timer}
        <MockReview
          session={session}
          busy={busy}
          onGo={goTo}
          onBack={() => setReviewing(false)}
          onSubmit={() => { void run(finishReview) }}
        />
        {error && <p className="study-status" role="alert">{error}</p>}
        {retryNotice}
      </Screen>
    )
  }
  const reviewIndex = session.items.filter(({ state }) => state !== 'unavailable')
  const reviewPosition = reviewIndex.findIndex(({ id }) => id === item.id)
  const counts = reviewCounts(session)
  const reviewControls: ReactNode = review && (
    <div className="study-mock-controls">
      <button className="study-button study-button-secondary" type="button" disabled={busy || reviewPosition <= 0} onClick={() => goTo(reviewIndex[reviewPosition - 1].id)}>← 이전</button>
      <button className="study-button study-button-secondary study-flag" type="button" aria-pressed={!!item.flagged} disabled={busy} onClick={() => { void run(() => saveProgress(toggleFlag(session, item.id))) }}>
        <span aria-hidden="true">⚑</span> {item.flagged ? '표시 해제' : '표시'}
      </button>
      {reviewPosition < reviewIndex.length - 1
        ? <button className="study-button" type="button" disabled={busy || unsaved !== undefined} onClick={() => goTo(reviewIndex[reviewPosition + 1].id)}>다음 →</button>
        : <button className="study-button" type="button" disabled={busy || unsaved !== undefined} onClick={() => setReviewing(true)}>검토하기</button>}
      <button className="study-mock-sheet-toggle" type="button" aria-expanded={sheetOpen} onClick={() => setSheetOpen((value) => !value)}>
        문항 목록 · 답함 {counts.answered}/{counts.total}{counts.flagged ? ` · ⚑ ${counts.flagged}` : ''} <span aria-hidden="true">{sheetOpen ? '▾' : '▴'}</span>
      </button>
      {sheetOpen && (
        <div className="study-mock-sheet" role="region" aria-label="문항 목록">
          <NavigatorLegend />
          <MockNavigator session={session} busy={busy} onGo={(id) => { setSheetOpen(false); goTo(id) }} />
          <button className="study-button study-button-secondary" type="button" disabled={busy || unsaved !== undefined} onClick={() => { setSheetOpen(false); setReviewing(true) }}>제출 전 검토로</button>
        </div>
      )}
    </div>
  )
  if (mock && attempt) {
    return (
      <Screen view={view} focus={!!mock}>
        {timer}
        <AutoAdvance onAdvance={() => { void run(() => saveProgress(advanceStudySession(session))) }} />
        {error && <p className="study-status" role="alert">{error}</p>}
        {retryNotice}
      </Screen>
    )
  }
  return (
    <Screen view={view} focus={!!mock}>
      <QuizView
        timer={timer}
        mockMode={!!mock}
        notes={!mock}
        english={!mock && shown.lang === 'en' && question.lang === 'ko' ? {
          questionId: question.id,
          ko: { stem: question.stem, options: Object.fromEntries(question.options.map(({ id, text }) => [id, text])), explanation: question.explanation },
        } : undefined}
        termsFor={!mock && shown.lang === 'ko' ? question.id : undefined}
        onHelp={onHelp}
        reviewControls={reviewControls || undefined}
        question={{ ...summarizeQuestion(bank, entry, language), options }}
        language={language}
        onLanguage={setLanguage}
        position={position + 1}
        total={session.items.length}
        selectedIds={attempt?.selectedOptionIds ?? unsaved ?? item.draftOptionIds}
        feedback={attempt && !mock ? {
          correct: attempt.outcome === 'correct',
          correctOptionIds: correctOptionIds(question),
          rationale: shown.explanation,
          score: scoreSelection(question, attempt.selectedOptionIds),
          concept: conceptsById.get(question.topicIds[0]),
        } : undefined}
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
            } else if (mock) {
              // Mock exams move straight on: no feedback until the end.
              const next = await studyRepository.saveSession(advanceStudySession(saved.session), saved.session.version)
              setRecord({ session: next, attempts: [...attempts, saved.attempt] })
              setUnsavedDraft(undefined)
              if (next.status === 'completed') navigate(`/results/${next.id}`)
            } else {
              setRecord({ session: saved.session, attempts: [...attempts, saved.attempt] })
            }
          })
        }}
        onSkip={mock ? undefined : () => { void run(() => saveProgress(skipCurrentItem(session, item))) }}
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
