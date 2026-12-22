import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { SessionStartDialog, useSessionStart } from '../app/session-start'
import type { StudyBank } from '../app/study-bank'
import { errorMessage, Screen } from '../app/study-screen'
import { filterFacts, groupStats, latestPerQuestion, percent, rankAreas, summarize, toFacts, weeklyTrend } from '../domain/analytics'
import type { FactMode, GroupStat, Verdict } from '../domain/analytics'
import { minSolvedForVerdict } from '../domain/analytics'
import { mockFormats } from '../domain/mock'
import type { Attempt, PracticeQuestion, StudySession } from '../domain/models'
import { clientNeedLabels, clientNeeds, difficultyLabels, originLabels } from '../domain/question-labels'
import { defaultRecommendSettings, mixRecommendations, parseRecommendSettings, recommend, tunableKinds } from '../domain/recommend'
import type { Recommendation, RecommendSettings, RecommendWeight } from '../domain/recommend'
import { practiceFor } from '../domain/weak-areas'
import { chartColors, Donut, resultColors, ScoreRing } from './charts'
import { parseBackup } from '../domain/backup'
import { getNotes, mergeNotes } from '../storage/notes'
import { getHelpUsed, helpKey, mergeHelpUsed, useHelpUsed } from '../storage/help-used'
import { getVocab, mergeVocab } from '../storage/vocab'
import { studyRepository } from '../storage/studyRepository'
import type { QuestionKind } from './study-views'
import '../styles/stats.css'

type Dimension = 'need' | 'category' | 'concept' | 'level' | 'kind' | 'origin'
type Period = 'all' | '30' | '7'

const kindLabels: Record<QuestionKind, string> = { single_select: '단일 선택', multiple_select: '복수 선택 (SATA)' }
const dimensions: { id: Dimension; label: string }[] = [
  { id: 'need', label: '출제 영역' },
  { id: 'category', label: '분야' },
  { id: 'concept', label: '개념' },
  { id: 'level', label: '난이도' },
  { id: 'kind', label: '문항 유형' },
  { id: 'origin', label: '출처' },
]
const verdictText: Record<Verdict, { icon: string; label: string }> = {
  strong: { icon: '★', label: '잘 잡힌 영역' },
  weak: { icon: '▲', label: '더 다져볼 영역' },
  steady: { icon: '●', label: '보통' },
  early: { icon: '…', label: '아직 판단하기 일러요' },
}

const settingsKey = 'nclex-recommend-settings'

function loadSettings(): RecommendSettings {
  try {
    const raw = localStorage.getItem(settingsKey)
    return raw ? parseRecommendSettings(JSON.parse(raw)) : defaultRecommendSettings
  } catch {
    return defaultRecommendSettings
  }
}

interface History { sessions: StudySession[]; attempts: Attempt[]; bookmarks: Set<string>; loadedAt: number }

function weekLabel(start: number) {
  const date = new Date(start)
  return `${date.getMonth() + 1}/${date.getDate()}주`
}

export default function StatsPage({ bank }: { bank: StudyBank }) {
  const navigate = useNavigate()
  const start = useSessionStart(bank.bankVersion)
  const [history, setHistory] = useState<History>()
  const [loadError, setLoadError] = useState<string>()
  const [dimension, setDimension] = useState<Dimension>('need')
  const [period, setPeriod] = useState<Period>('all')
  const [mode, setMode] = useState<FactMode>('all')
  const [settings, setSettings] = useState<RecommendSettings>(loadSettings)
  function saveSettings(next: RecommendSettings) {
    setSettings(next)
    try { localStorage.setItem(settingsKey, JSON.stringify(next)) } catch { /* private mode: keep for this visit */ }
  }

  useEffect(() => {
    let live = true
    function refresh() {
      Promise.all([studyRepository.listStudyHistory(), studyRepository.listBookmarks().catch(() => [])]).then(
        ([data, bookmarks]) => { if (live) { setHistory({ ...data, bookmarks: new Set(bookmarks.map(({ questionId }) => questionId)), loadedAt: Date.now() }); setLoadError(undefined) } },
        (reason: unknown) => { if (live) setLoadError(errorMessage(reason)) },
      )
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => { live = false; window.removeEventListener('focus', refresh) }
  }, [])

  const topicTitles = useMemo(() => new Map(bank.practiceTopics.map(({ id, title }) => [id, typeof title === 'string' ? title : title.ko])), [bank])
  const helpUsed = useHelpUsed()
  const [showAllConcepts, setShowAllConcepts] = useState(false)
  const categoryOf = useMemo(() => {
    const topics = new Map(bank.practiceTopics.map((topic) => [topic.id, topic.categoryId]))
    const labels = new Map(bank.practiceCategories.map(({ id, label }) => [id, label]))
    return (question: PracticeQuestion) => {
      const key = topics.get(question.topicIds[0]) ?? 'other'
      return { key, label: labels.get(key) ?? '기타' }
    }
  }, [bank])

  const view = useMemo(() => {
    if (!history) return undefined
    const mockIds = new Set(history.sessions.filter((session) => session.mode === 'mock').map(({ id }) => id))
    const all = toFacts(bank.practiceQuestions, history.attempts, mockIds)
    const since = period === 'all' ? undefined : history.loadedAt - Number(period) * 86_400_000
    const facts = filterFacts(all, { mode, since })
    const groupers: Record<Dimension, { of: (question: PracticeQuestion) => { key: string; label: string }; order?: string[] }> = {
      need: { of: ({ clientNeed }) => ({ key: clientNeed, label: clientNeedLabels[clientNeed] }), order: clientNeeds.map(({ id }) => id) },
      category: { of: categoryOf, order: bank.practiceCategories.map(({ id }) => id) },
      concept: { of: ({ topicIds }) => ({ key: topicIds[0] ?? 'none', label: topicTitles.get(topicIds[0] ?? '') ?? '기타 개념' }) },
      level: { of: ({ difficulty }) => ({ key: String(difficulty), label: difficultyLabels[difficulty] }), order: ['1', '2', '3'] },
      kind: { of: ({ kind }) => ({ key: kind, label: kindLabels[kind] }), order: ['single_select', 'multiple_select'] },
      origin: { of: ({ origin }) => ({ key: origin, label: originLabels[origin] }), order: ['web', 'generated', 'recalled'] },
    }
    const byNeed = groupStats(facts, bank.practiceQuestions, groupers.need.of, groupers.need.order)
    const byCategory = groupStats(facts, bank.practiceQuestions, groupers.category.of, groupers.category.order)
    const needRank = rankAreas(byNeed)
    const categoryRank = rankAreas(byCategory)
    const tagged = (list: GroupStat[], dim: Dimension) => list.map((stat) => ({ stat, dim }))
    const mocks = history.sessions
      .filter((session) => session.mode === 'mock' && session.status === 'completed')
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, 3)
      .map((session) => {
        const sessionFacts = all.filter(({ attempt }) => attempt.sessionId === session.id)
        const total = session.items.filter(({ state }) => state !== 'unavailable').length
        const answeredMax = sessionFacts.reduce((sum, { maxPoints }) => sum + maxPoints, 0)
        const unansweredMax = Math.max(0, total - sessionFacts.length)
        return { session, rate: percent(sessionFacts.reduce((sum, { points }) => sum + points, 0), answeredMax + unansweredMax), total }
      })
    const latestFiltered = latestPerQuestion(facts)
    const results = {
      correct: latestFiltered.filter(({ points, maxPoints }) => points === maxPoints).length,
      partial: latestFiltered.filter(({ points, maxPoints }) => points > 0 && points < maxPoints).length,
      wrong: latestFiltered.filter(({ points }) => points === 0).length,
    }
    const solvedByNeed = new Map<string, number>()
    for (const { question } of latestFiltered) solvedByNeed.set(question.clientNeed, (solvedByNeed.get(question.clientNeed) ?? 0) + 1)
    return {
      facts,
      results,
      needShare: clientNeeds.map(({ id, label, weight }, index) => ({ key: id, label, value: solvedByNeed.get(id) ?? 0, color: chartColors[index % chartColors.length], note: `시험 ${weight}%` })),
      recommendations: recommend({ questions: bank.practiceQuestions, facts: all, bookmarkedIds: history.bookmarks, categoryOf, now: history.loadedAt, size: settings.size, weights: settings.weights }),
      latest: latestPerQuestion(all),
      summary: summarize(facts, bank.practiceQuestions.length, history.loadedAt),
      stats: dimension === 'concept'
        // Hundreds of concepts: show the ones already practised, weakest first.
        ? groupStats(facts, bank.practiceQuestions, groupers.concept.of).filter(({ solved }) => solved > 0)
          .sort((left, right) => left.percent - right.percent || right.solved - left.solved)
        : groupStats(facts, bank.practiceQuestions, groupers[dimension].of, groupers[dimension].order)
          .filter(({ bankCount, solved }) => bankCount > 0 || solved > 0),
      conceptTotals: (() => {
        const all = groupStats(facts, bank.practiceQuestions, groupers.concept.of)
        return { total: all.length, touched: all.filter(({ solved }) => solved > 0).length, mastered: all.filter(({ solved, bankCount, percent: rate }) => solved === bankCount && rate >= 80).length }
      })(),
      grouper: groupers[dimension].of,
      weak: [...tagged(needRank.weak, 'need'), ...tagged(categoryRank.weak, 'category')].sort((l, r) => l.stat.percent - r.stat.percent).slice(0, 3),
      strong: [...tagged(needRank.strong, 'need'), ...tagged(categoryRank.strong, 'category')].sort((l, r) => r.stat.percent - l.stat.percent).slice(0, 3),
      trend: weeklyTrend(facts, history.loadedAt),
      mocks,
      groupers,
    }
  }, [bank, history, period, mode, dimension, categoryOf, settings, topicTitles])

  const helped = view?.facts.filter(({ attempt }) => helpUsed[helpKey(attempt.sessionId, attempt.itemId)]) ?? []

  function practice(dim: Dimension, key: string) {
    if (!view) return
    const of = view.groupers[dim].of
    void start.start(practiceFor(bank.practiceQuestions, (question) => of(question).key === key, view.latest.map(({ attempt }) => attempt), 10))
  }

  function bankLink(dim: Dimension, key: string) {
    if (dim === 'concept') return `/archive?topic=${encodeURIComponent(key)}`
    const param = { need: 'need', category: 'category', level: 'level', kind: 'kind', origin: 'origin' }[dim]
    return `/?${param}=${encodeURIComponent(key)}`
  }

  function exportBackup() {
    void Promise.all([studyRepository.listStudyHistory(), studyRepository.listBookmarks()]).then(([data, bookmarks]) => {
      const blob = new Blob([JSON.stringify({ app: 'nclex-test-study', exportedAt: new Date().toISOString(), bankVersion: bank.bankVersion, ...data, bookmarks, notes: getNotes(), vocab: getVocab(), helpUsed: getHelpUsed() }, null, 1)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `nclex-study-backup-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }, (reason: unknown) => setLoadError(errorMessage(reason)))
  }

  const [importStatus, setImportStatus] = useState<string>()
  async function importBackup(file: File) {
    setImportStatus('기록을 읽는 중이에요.')
    try {
      const data = parseBackup(JSON.parse(await file.text()))
      const added = await studyRepository.importRecords(data)
      const notes = mergeNotes(data.notes as Record<string, never>)
      const words = mergeVocab(data.vocab)
      mergeHelpUsed(data.helpUsed)
      setImportStatus(`가져왔어요: 풀이 ${added.attempts}개, 세션 ${added.sessions}개, 북마크 ${added.bookmarks}개, 메모 ${notes}개, 단어 ${words}개. 이미 있던 기록은 그대로 두었어요.${data.skipped ? ` 형식이 맞지 않은 ${data.skipped}개는 건너뛰었어요.` : ''}`)
      const [history, bookmarks] = await Promise.all([studyRepository.listStudyHistory(), studyRepository.listBookmarks()])
      setHistory({ ...history, bookmarks: new Set(bookmarks.map(({ questionId }) => questionId)), loadedAt: Date.now() })
    } catch (reason) {
      setImportStatus(reason instanceof SyntaxError ? 'JSON 파일을 읽지 못했어요.' : errorMessage(reason))
    }
  }

  const maxWeek = Math.max(1, ...(view?.trend.map(({ attempts }) => attempts) ?? [1]))

  return (
    <Screen view="stats">
      <div className="stats-page">
        <header className="stats-hero">
          <h1>내 학습 분석</h1>
          <p>이 기기에 저장된 풀이 기록으로 계산해요. 다른 사람과 비교하거나 합격을 예측하지 않아요. 득점률은 문항마다 가장 최근 풀이의 부분점수 기준이에요.</p>
        </header>


        {view && <Recommendations cards={view.recommendations} settings={settings} onSettings={saveSettings} busy={start.busy} onStart={(questions) => { void start.start(questions) }} />}

        <div className="stats-controls">
          <fieldset>
            <legend>기간</legend>
            {([['all', '전체'], ['30', '최근 30일'], ['7', '최근 7일']] as const).map(([value, label]) => (
              <label key={value}><input type="radio" name="stats-period" checked={period === value} onChange={() => setPeriod(value)} />{label}</label>
            ))}
          </fieldset>
          <fieldset>
            <legend>풀이 종류</legend>
            {([['all', '전체'], ['practice', '연습'], ['mock', '모의고사']] as const).map(([value, label]) => (
              <label key={value}><input type="radio" name="stats-mode" checked={mode === value} onChange={() => setMode(value)} />{label}</label>
            ))}
          </fieldset>
        </div>

        {!history && !loadError && <p className="study-status" role="status">풀이 기록을 불러오는 중이에요.</p>}
        {loadError && <p className="study-status" role="alert">{loadError}</p>}

        {view && view.facts.length === 0 && (
          <section className="stats-card stats-empty" aria-labelledby="stats-empty-heading">
            <h2 id="stats-empty-heading">{history?.attempts.length ? '이 조건에 맞는 풀이가 없어요' : '아직 푼 문제가 없어요'}</h2>
            <p>문제를 풀면 분야별로 몇 문항을 풀었는지, 득점률이 얼마인지, 어디가 강하고 약한지 여기에 정리돼요. 영역마다 {minSolvedForVerdict}문항 이상 풀면 강약을 알려 드려요.</p>
            <div className="stats-actions">
              <button className="study-button" type="button" onClick={() => navigate('/')}>문제 풀러 가기</button>
              <button className="study-button study-button-secondary" type="button" onClick={() => navigate('/mock')}>모의고사 보기</button>
            </div>
          </section>
        )}

        {view && view.facts.length > 0 && (
          <>
            <section className="stats-summary" aria-label="요약">
              <div><span>푼 문항</span><strong>{view.summary.solved}</strong><small>전체 {bank.practiceQuestions.length}문항 중 {view.summary.coverage}%</small></div>
              <div><span>득점률</span><strong>{view.summary.percent}%</strong><small>{view.summary.earned}/{view.summary.max}점</small></div>
              <div><span>완전 정답</span><strong>{view.summary.fullyCorrect}</strong><small>문항</small></div>
              <div><span>최근 7일</span><strong>{view.summary.activeDays}일</strong><small>총 풀이 {view.summary.attempts}회</small></div>
            </section>

            <section className="stats-card" aria-labelledby="stats-overview-heading">
              <h2 id="stats-overview-heading">한눈에 보기</h2>
              <div className="stats-charts">
                <ScoreRing value={view.summary.percent} label="득점률" sub={`${view.summary.earned}/${view.summary.max}점`} tone={view.summary.percent >= 75 ? 'good' : view.summary.percent >= 60 ? 'accent' : 'warn'} />
                <Donut
                  label="문항별 최근 결과"
                  center={view.summary.solved}
                  sub="푼 문항"
                  slices={[
                    { key: 'correct', label: '정답', value: view.results.correct, color: resultColors.correct },
                    { key: 'partial', label: '부분 정답', value: view.results.partial, color: resultColors.partial },
                    { key: 'wrong', label: '오답', value: view.results.wrong, color: resultColors.wrong },
                  ]}
                />
                <Donut
                  label="문제은행 진도"
                  center={`${view.summary.coverage}%`}
                  sub="진도"
                  slices={[
                    { key: 'solved', label: '푼 문항', value: view.summary.solved, color: '#c2185b' },
                    { key: 'left', label: '안 푼 문항', value: Math.max(0, bank.practiceQuestions.length - view.summary.solved), color: resultColors.unseen },
                  ]}
                />
                <Donut label="출제 영역별 푼 문항 (시험 비중과 비교)" center={view.summary.solved} sub="문항" slices={view.needShare} />
              </div>
              {helped.length > 0 && (
                <p className="stats-muted stats-helped">💡 영어로 풀 때 단어 뜻이나 한국어를 보고 답한 풀이 {helped.length}회 · 득점률 {percent(helped.reduce((sum, { points }) => sum + points, 0), helped.reduce((sum, { maxPoints }) => sum + maxPoints, 0))}%</p>
              )}
            </section>

            <div className="stats-split">
              <section className="stats-card" aria-labelledby="stats-weak-heading">
                <h2 id="stats-weak-heading"><span aria-hidden="true">▲</span> 더 다져볼 영역</h2>
                {view.weak.length === 0
                  ? <p className="stats-muted">아직 눈에 띄게 약한 영역이 없어요. 영역마다 {minSolvedForVerdict}문항 이상 풀면 판단해요.</p>
                  : (
                    <ul className="stats-areas">
                      {view.weak.map(({ stat, dim }) => (
                        <li key={`${dim}-${stat.key}`}>
                          <span><strong>{stat.label}</strong> {stat.percent}% · {stat.solved}문항</span>
                          <button className="study-button" type="button" disabled={start.busy} onClick={() => practice(dim, stat.key)}>10문항 연습</button>
                        </li>
                      ))}
                    </ul>
                  )}
              </section>
              <section className="stats-card" aria-labelledby="stats-strong-heading">
                <h2 id="stats-strong-heading"><span aria-hidden="true">★</span> 잘 잡힌 영역</h2>
                {view.strong.length === 0
                  ? <p className="stats-muted">득점률 75% 이상인 영역이 생기면 여기에 보여요.</p>
                  : (
                    <ul className="stats-areas">
                      {view.strong.map(({ stat, dim }) => (
                        <li key={`${dim}-${stat.key}`}><span><strong>{stat.label}</strong> {stat.percent}% · {stat.solved}문항</span></li>
                      ))}
                    </ul>
                  )}
              </section>
            </div>

            <section className="stats-card" aria-labelledby="stats-breakdown-heading">
              <h2 id="stats-breakdown-heading">기준별 풀이량과 득점률</h2>
              <div className="stats-tabs" role="radiogroup" aria-label="보기 기준">
                {dimensions.map(({ id, label }) => (
                  <label key={id} className={dimension === id ? 'active' : undefined}>
                    <input type="radio" name="stats-dimension" checked={dimension === id} onChange={() => setDimension(id)} />{label}
                  </label>
                ))}
              </div>
              {dimension === 'concept' && (
                <p className="stats-muted">
                  개념 {view.conceptTotals.total}개 중 {view.conceptTotals.touched}개를 풀어 봤고, {view.conceptTotals.mastered}개는 문항을 다 풀고 80% 이상이에요. 푼 개념만 득점률이 낮은 순서로 보여요.
                </p>
              )}
              {dimension === 'concept' && !view.stats.length && <p className="stats-muted">아직 푼 개념이 없어요.</p>}
              <ul className="stats-rows" aria-label={`${dimensions.find(({ id }) => id === dimension)?.label}별 득점률`}>
                {(dimension === 'concept' && !showAllConcepts ? view.stats.slice(0, 12) : view.stats).map((stat) => (
                  <li key={stat.key} className={`verdict-${stat.verdict}`}>
                    <div className="stats-row-head">
                      <strong>{stat.label}</strong>
                      <span className="stats-verdict"><span aria-hidden="true">{verdictText[stat.verdict].icon}</span> {verdictText[stat.verdict].label}</span>
                    </div>
                    <div className="stats-bar" role="img" aria-label={`득점률 ${stat.solved ? `${stat.percent}%` : '기록 없음'}`}>
                      <span style={{ width: `${stat.solved ? Math.max(2, stat.percent) : 0}%` }} />
                    </div>
                    <div className="stats-row-foot">
                      <span>{stat.solved ? `${stat.percent}%` : '—'} · 푼 문항 {stat.solved}/{stat.bankCount} · 풀이 {stat.attempts}회</span>
                      <span className="stats-row-links">
                        <button type="button" className="stats-link" disabled={start.busy || stat.bankCount === 0} onClick={() => practice(dimension, stat.key)}>연습</button>
                        <Link to={bankLink(dimension, stat.key)}>{dimension === 'concept' ? '개념 보기' : '문제 보기'}</Link>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              {dimension === 'concept' && view.stats.length > 12 && (
                <button type="button" className="stats-link" onClick={() => setShowAllConcepts((value) => !value)}>
                  {showAllConcepts ? '12개만 보기' : `푼 개념 ${view.stats.length}개 모두 보기`}
                </button>
              )}
            </section>

            <section className="stats-card" aria-labelledby="stats-trend-heading">
              <h2 id="stats-trend-heading">주간 추이 (최근 8주)</h2>
              <ol className="stats-trend">
                {view.trend.map((week) => (
                  <li key={week.start}>
                    <span className="stats-trend-label">{weekLabel(week.start)}</span>
                    <span className="stats-trend-bar" aria-hidden="true"><span style={{ width: `${week.attempts / maxWeek * 100}%` }} /></span>
                    <span className="stats-trend-value">{week.attempts ? `${week.attempts}회 · ${week.percent}%` : '풀이 없음'}</span>
                  </li>
                ))}
              </ol>
            </section>

            {view.mocks.length > 0 && (
              <section className="stats-card" aria-labelledby="stats-mock-heading">
                <h2 id="stats-mock-heading">최근 모의고사</h2>
                <ul className="stats-areas">
                  {view.mocks.map(({ session, rate, total }) => (
                    <li key={session.id}>
                      <span><strong>{session.mock ? mockFormats[session.mock.format].label : '모의고사'}</strong> {new Date(session.createdAt).toLocaleDateString('ko-KR')} · {total}문항 · {rate}%</span>
                      <Link to={`/results/${session.id}`}>리포트</Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        <section className="stats-card" aria-labelledby="stats-backup-heading">
          <h2 id="stats-backup-heading">기록 백업</h2>
          <p className="stats-muted">기록은 이 브라우저에만 저장돼요. 브라우저 데이터를 지우면 사라지니 가끔 파일로 내려받아 두세요. 다른 기기에서 내보낸 파일을 가져오면 없는 기록만 더해요.</p>
          <div className="stats-actions">
            <button className="study-button study-button-secondary" type="button" onClick={exportBackup}>기록 내보내기 (JSON)</button>
            <label className="study-button study-button-secondary stats-import">
              기록 가져오기 (JSON)
              <input type="file" accept="application/json,.json" onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void importBackup(file)
              }} />
            </label>
          </div>
          {importStatus && <p className="stats-muted" role="status">{importStatus}</p>}
        </section>
      </div>
      <SessionStartDialog start={start} />
    </Screen>
  )
}

const weightLabels: Record<RecommendWeight, string> = { 0: '끄기', 1: '보통', 2: '우선' }

function RecommendSettingsPanel({ settings, onChange }: { settings: RecommendSettings; onChange: (next: RecommendSettings) => void }) {
  return (
    <details className="stats-recommend-settings">
      <summary>추천 설정 <span className="stats-muted">(이유별 비중 · 카드당 문항 수)</span></summary>
      <p className="stats-muted">‘우선’은 카드를 앞으로 올리고 섞어 풀기에서 두 배로 넣어요. ‘끄기’는 그 이유의 카드를 숨겨요. 설정은 이 기기에만 저장돼요.</p>
      <ul>
        {tunableKinds.map(({ kind, label }) => (
          <li key={kind}>
            <span>{label}</span>
            <span className="stats-weight" role="radiogroup" aria-label={`${label} 비중`}>
              {([0, 1, 2] as const).map((weight) => (
                <label key={weight} className={settings.weights[kind] === weight ? 'active' : undefined}>
                  <input type="radio" name={`weight-${kind}`} checked={settings.weights[kind] === weight}
                    onChange={() => onChange({ ...settings, weights: { ...settings.weights, [kind]: weight } })} />
                  {weightLabels[weight]}
                </label>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <div className="stats-settings-row">
        <label>카드당 문항 수{' '}
          <select value={settings.size} onChange={(event) => onChange({ ...settings, size: Number(event.target.value) as RecommendSettings['size'] })}>
            {[5, 10, 20].map((value) => <option key={value} value={value}>{value}문항</option>)}
          </select>
        </label>
        <button type="button" className="stats-link" onClick={() => onChange(defaultRecommendSettings)}>기본값으로</button>
      </div>
    </details>
  )
}

function Recommendations({ cards, busy, onStart, settings, onSettings }: {
  cards: Recommendation[]
  busy: boolean
  onStart: (questions: Recommendation['questions']) => void
  settings: RecommendSettings
  onSettings: (next: RecommendSettings) => void
}) {
  if (!cards.length) {
    return (
      <section className="stats-card stats-recommend" aria-labelledby="stats-recommend-heading">
        <h2 id="stats-recommend-heading">다음에 풀 문제 추천</h2>
        <p className="stats-muted">켜 둔 이유에 맞는 문항이 지금은 없어요. 추천 설정에서 다른 이유를 켜 보세요.</p>
        <RecommendSettingsPanel settings={settings} onChange={onSettings} />
      </section>
    )
  }
  const mixed = mixRecommendations(cards, settings.size, settings.weights)
  const [first, ...rest] = cards
  return (
    <section className="stats-card stats-recommend" aria-labelledby="stats-recommend-heading">
      <div className="stats-recommend-head">
        <h2 id="stats-recommend-heading">다음에 풀 문제 추천</h2>
        {cards.length > 1 && (
          <button className="study-button" type="button" disabled={busy || !mixed.length} onClick={() => onStart(mixed)}>
            추천 {mixed.length}문항 섞어 풀기
          </button>
        )}
      </div>
      <p className="stats-muted">내 풀이 기록(오답, 약한 영역, 복습 시기, 덜 푼 영역, 난이도)을 보고 골랐어요.</p>
      <RecommendSettingsPanel settings={settings} onChange={onSettings} />
      <ul className="stats-recommend-list">
        {[first, ...rest].map((card, index) => (
          <li key={card.kind} className={index === 0 ? 'stats-recommend-primary' : undefined}>
            <span className={`stats-chip stats-chip-${card.kind}`}>{card.chip}</span>
            <strong>{card.title}</strong>
            <p>{card.reason}</p>
            <button className={`study-button${index === 0 ? '' : ' study-button-secondary'}`} type="button" disabled={busy} onClick={() => onStart(card.questions)}>
              바로 시작 <span aria-hidden="true">→</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
