import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router'
import { SessionStartDialog, useSessionStart } from '../app/session-start'
import type { StudyBank } from '../app/study-bank'
import { errorMessage, Screen } from '../app/study-screen'
import type { Attempt, MockFormat, StudySession } from '../domain/models'
import { buildMockQuestions, formatClock, mockFormatIds, mockFormats, percentOf, readiness, remainingMs, scoreBy } from '../domain/mock'
import { studyRepository } from '../storage/studyRepository'
import '../styles/archive.css'
import '../styles/mock.css'

interface History { session: StudySession; attempts: Attempt[] }

const rules = [
  '답을 제출하면 바로 다음 문항으로 넘어가요. 되돌아가거나 건너뛸 수 없어요.',
  '정답과 해설은 끝난 뒤 리포트에서 한 번에 보여 줘요. 푸는 동안에는 난이도도 숨겨요.',
  '복수 선택은 +1/−1 부분점수(문항 최저 0점)로 채점해요.',
  '일시정지가 없어요. 창을 닫아도 시간은 흐르고, 다시 열면 이어서 풀 수 있어요.',
  '시간이 끝나면 남은 문항은 미응답(0점)으로 처리하고 자동으로 제출해요.',
]

const reviewRules = [
  '답을 고르면 바로 저장돼요. 이전·다음으로 오가며 답을 바꾸고, 다시 볼 문항은 ⚑ 표시해 두세요.',
  '마지막에 ‘제출 전 검토’에서 답한 문항·안 한 문항·표시한 문항을 확인하고 한 번에 제출해요.',
  '정답과 해설은 제출한 뒤 리포트에서 보여 줘요. 푸는 동안에는 난이도도 숨겨요.',
  '복수 선택은 +1/−1 부분점수(문항 최저 0점)로 채점해요.',
  '일시정지가 없어요. 시간이 끝나면 그때까지 고른 답으로 자동 제출해요.',
]

function formatDate(value: string) {
  return new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
}

export default function MockPage({ bank }: { bank: StudyBank }) {
  const formatName = useId()
  const start = useSessionStart(bank.bankVersion)
  const [format, setFormat] = useState<MockFormat>('mini')
  const [preferUnseen, setPreferUnseen] = useState(true)
  const [review, setReview] = useState(false)
  const [active, setActive] = useState<StudySession | null>(null)
  const [history, setHistory] = useState<History[]>()
  const [seen, setSeen] = useState<Set<string>>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    let current = true
    Promise.all([
      studyRepository.getActiveSession(),
      studyRepository.listMockSessions(),
      studyRepository.getLatestAttempts(bank.practiceQuestions),
    ]).then(
      ([session, mocks, latest]) => {
        if (!current) return
        setActive(session)
        setHistory(mocks.sort((left, right) => right.session.createdAt.localeCompare(left.session.createdAt)))
        setSeen(new Set(latest.map(({ questionId }) => questionId)))
      },
      (reason: unknown) => {
        if (!current) return
        setError(errorMessage(reason))
        // Still allow starting: without history every question just counts as unseen.
        setSeen((value) => value ?? new Set())
        setHistory((value) => value ?? [])
      },
    )
    return () => { current = false }
  }, [bank])

  const chosen = mockFormats[format]
  const available = bank.practiceQuestions.length
  const activeMock = active?.mode === 'mock' ? active : undefined

  function begin() {
    const questions = buildMockQuestions(bank.practiceQuestions, chosen.questions, { seen, preferUnseen })
    void start.start(questions, undefined, { format, durationMinutes: chosen.minutes, ...(review ? { review: true } : {}) })
  }

  return (
    <Screen view="mock">
      <div className="archive-library mock-page">
        <header className="archive-panel archive-hero">
          <h1>모의고사</h1>
          <p className="archive-source">실제 시험처럼 시간 제한 안에서 피드백 없이 풀고, 끝난 뒤 분야별·난이도별 리포트를 확인하세요. 고정 문항 연습이며 NCLEX의 적응형(CAT) 판정을 재현하지 않아요.</p>
        </header>

        {activeMock?.mock && (
          <section className="archive-panel mock-resume" aria-label="진행 중인 모의고사">
            <p><strong>진행 중인 모의고사</strong> · {mockFormats[activeMock.mock.format].label} · 남은 시간 {formatClock(remainingMs(activeMock.mock))}</p>
            <button className="study-button" type="button" onClick={() => start.resume(activeMock)}>
              {remainingMs(activeMock.mock) === 0 ? '시간 종료 · 채점하고 리포트 보기' : '이어 풀기'} <span aria-hidden="true">→</span>
            </button>
          </section>
        )}

        <section className="archive-panel mock-setup" aria-labelledby="mock-setup-heading">
          <h2 id="mock-setup-heading">형식 고르기</h2>
          <div className="mock-formats" role="radiogroup" aria-label="모의고사 형식">
            {mockFormatIds.map((id) => {
              const item = mockFormats[id]
              return (
                <label key={id} className={`mock-format${format === id ? ' selected' : ''}`}>
                  <input type="radio" name={formatName} value={id} checked={format === id} onChange={() => setFormat(id)} />
                  <strong>{item.label}</strong>
                  <span>{Math.min(item.questions, available)}문항 · {item.minutes}분</span>
                </label>
              )
            })}
          </div>
          <h2 className="mock-subheading">진행 방식</h2>
          <div className="mock-modes" role="radiogroup" aria-label="진행 방식">
            <label className={`mock-mode${review ? '' : ' selected'}`}>
              <input type="radio" name={`${formatName}-mode`} checked={!review} onChange={() => setReview(false)} />
              <strong>실전 모드</strong>
              <span>NCLEX처럼 한 문항씩 제출, 되돌아가기 없음</span>
            </label>
            <label className={`mock-mode${review ? ' selected' : ''}`}>
              <input type="radio" name={`${formatName}-mode`} checked={review} onChange={() => setReview(true)} />
              <strong>검토 모드</strong>
              <span>⚑ 표시 · 이전 문항 이동 · 제출 전 검토</span>
            </label>
          </div>
          <label className="mock-check">
            <input type="checkbox" checked={preferUnseen} onChange={(event) => setPreferUnseen(event.currentTarget.checked)} />
            풀어 본 적 없는 문항 먼저
          </label>
          <details className="mock-rules-box">
            <summary>규칙 {(review ? reviewRules : rules).length}가지 보기</summary>
            <ol className="mock-rules">
              {(review ? reviewRules : rules).map((rule) => <li key={rule}>{rule}</li>)}
            </ol>
            <p className="archive-source">출제 영역은 NCSBN 2026 RN 시험 계획의 Client Needs 비율(범위의 중간값)에, 난이도는 쉬움 25% · 보통 50% · 어려움 25%에 가깝게 맞춰요.</p>
          </details>
          {(error || (!start.confirmation && start.error)) && <p className="study-status" role="alert">{error ?? start.error}</p>}
          <div className="mock-start-bar">
            <span>{chosen.label} · {Math.min(chosen.questions, available)}문항 · {chosen.minutes}분 · {review ? '검토 모드' : '실전 모드'}</span>
            <button className="study-button mock-start" type="button" onClick={begin} disabled={start.busy || !seen}>
              {chosen.label} 모의고사 시작 <span aria-hidden="true">→</span>
            </button>
          </div>
        </section>

        <section className="archive-group" aria-labelledby="mock-history-heading">
          <div className="archive-group-heading"><h2 id="mock-history-heading">지난 모의고사</h2><span>{history?.length ?? 0}회</span></div>
          {history?.length ? (
            <ul className="mock-history">
              {history.map(({ session, attempts }) => {
                const groups = scoreBy(session, attempts, bank.questions, () => ({ key: 'all', label: '전체' }))
                const total = groups[0] ?? { earned: 0, max: 0 }
                const percent = percentOf(total)
                const band = readiness(total.max ? total.earned / total.max * 100 : 0)
                return (
                  <li key={session.id} className="archive-panel">
                    <Link to={`/results/${session.id}`}>
                      <span>{formatDate(session.createdAt)} · {session.mock ? mockFormats[session.mock.format].label : '모의고사'}</span>
                      <strong>{percent}%</strong>
                      <span className={`mock-band ${band.tone}`}>{band.label}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : <p className="archive-source">{history ? '아직 끝낸 모의고사가 없어요.' : '기록을 불러오는 중이에요.'}</p>}
        </section>
      </div>
      <SessionStartDialog start={start} />
    </Screen>
  )
}
