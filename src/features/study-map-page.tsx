import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { StudyBank } from '../app/study-bank'
import { Screen } from '../app/study-screen'
import { publishedCategories, publishedConcepts, publishedReviewGroups } from '../content/published-concepts'
import { toFacts } from '../domain/analytics'
import { buildStudyPath, passPercent, questionProgress } from '../domain/study-path'
import type { Level, PathLesson, PathStep, QuestionProgress, StepStatus } from '../domain/study-path'
import { studyRepository } from '../storage/studyRepository'
import { look, shortLabel } from './category-look'
import { Hero, ProgressRing, StatTiles } from './ui-kit'
import '../styles/study-map.css'

const categoryLabels = new Map(publishedCategories.map(({ id, label }) => [id, label]))
const levelLabel: Record<Level, string> = { 1: '쉬움', 2: '보통', 3: '어려움' }
const levelPips: Record<Level, string> = { 1: '●○○', 2: '●●○', 3: '●●●' }
const statusLabel: Record<StepStatus, string> = { locked: '권장 순서 전', open: '시작 전', progress: '진행 중', done: '통과' }
const normalize = (value: string) => value.normalize('NFC').toLowerCase()
const conceptIndex = publishedConcepts.map((concept) => ({
  concept,
  text: normalize([concept.title, concept.englishTitle, concept.tag, concept.summary, ...concept.notes].join(' ')),
}))

function ConceptBrowser({ questionCounts }: { questionCounts: Map<string, number> }) {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const keywords = normalize(query).trim().split(/\s+/).filter(Boolean)
  const matches = conceptIndex.filter(({ concept, text }) => (
    (!category || concept.categoryId === category) && keywords.every((keyword) => text.includes(keyword))
  ))

  function setFilter(key: 'q' | 'category', value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  return (
    <section className="ui-card study-map-section" aria-labelledby="study-map-concepts-heading">
      <h2 id="study-map-concepts-heading">개념 찾아보기</h2>
      <div className="study-map-filters">
        <label>
          개념 검색
          <input type="search" value={query} onChange={(event) => setFilter('q', event.currentTarget.value)} placeholder="한국어 또는 영어로 검색" />
        </label>
        <label>
          분야
          <select value={category} onChange={(event) => setFilter('category', event.currentTarget.value)}>
            <option value="">전체 분야</option>
            {publishedCategories.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className="study-map-result-count">
        <p role="status">{matches.length}개 개념</p>
        {(query || category) && (
          <button
            type="button"
            className="study-header-link"
            onClick={() => {
              const next = new URLSearchParams(params)
              next.delete('q')
              next.delete('category')
              setParams(next, { replace: true })
            }}
          >
            필터 초기화
          </button>
        )}
      </div>
      {!query && !category
        ? <p className="ui-muted">검색어를 넣거나 분야를 고르면 개념이 나와요.</p>
        : matches.length === 0 ? <p className="study-empty">조건에 맞는 개념이 없습니다.</p> : (
          <ul className="study-map-concepts" role="list">
            {matches.slice(0, 60).map(({ concept }) => {
              const count = questionCounts.get(concept.id) ?? 0
              return (
                <li key={concept.id}>
                  <details className="study-map-concept">
                    <summary>
                      <span className="study-map-concept-name">
                        <strong>{concept.title}</strong>
                        <span lang="en">{concept.englishTitle}</span>
                      </span>
                      <span className="study-map-concept-label">{categoryLabels.get(concept.categoryId)}</span>
                      <span className="study-map-concept-chevron" aria-hidden="true" />
                    </summary>
                    <div className="study-map-concept-body">
                      <h3>핵심 요약</h3>
                      <p>{concept.summary}</p>
                      {concept.notes.length > 0 && <ul>{concept.notes.map((note) => <li key={note}>{note}</li>)}</ul>}
                      <div className="study-actions">
                        <Link className="study-button study-button-secondary" to={`/archive?scope=public&topic=${encodeURIComponent(concept.id)}`}>개념 정리 열기</Link>
                        {count > 0 && (
                          <Link className="study-button" to={`/practice?topic=${encodeURIComponent(concept.id)}`}>관련 문제 풀기{count > 1 ? ` (${count}문항)` : ''}</Link>
                        )}
                      </div>
                    </div>
                  </details>
                </li>
              )
            })}
          </ul>
        )}
      {matches.length > 60 && (query || category) && <p className="ui-muted">앞의 60개만 보여요. 검색어를 더 넣어 좁혀 보세요.</p>}
    </section>
  )
}

/** A difficulty node: shape and pips give the level, fill gives the status, and the surrounding text says both. */
function Node({ level, status, mastered, current, children }: { level: Level; status: StepStatus; mastered?: boolean; current?: boolean; children?: ReactNode }) {
  const face = children ?? (status === 'done' ? (mastered ? '★' : '✓') : status === 'locked' ? '🔒' : '')
  return (
    <span className={`sm-node level-${level} ${status}${current ? ' current' : ''}${mastered ? ' mastered' : ''}`} aria-hidden="true">
      <span className="sm-node-face">{face}</span>
    </span>
  )
}

function stepText(step: PathStep) {
  return `${levelLabel[step.level]} ${statusLabel[step.status]}${step.tried ? ` ${step.tried}/${step.total}문항 ${step.percent}%` : ` ${step.total}문항`}`
}

function TreeOverview({ steps, selected, onSelect, nextId }: { steps: PathStep[]; selected: string; onSelect: (categoryId: string) => void; nextId?: string }) {
  return (
    <section className="ui-card sm-tree-card" aria-labelledby="sm-tree-heading">
      <div className="sm-card-head">
        <h2 id="sm-tree-heading">단계 트리</h2>
        <p className="ui-muted">분야마다 <b>쉬움 → 보통 → 어려움</b> 순서로 올라가요. 분야를 누르면 아래에 레슨 경로가 열려요.</p>
      </div>
      <div className="sm-tree">
        <div className="sm-root" aria-hidden="true"><span>NCLEX</span></div>
        <ul className="sm-branches" aria-label="분야별 단계">
          {publishedCategories.map(({ id, label }) => {
            const own = steps.filter((step) => step.categoryId === id)
            const done = own.filter(({ status }) => status === 'done').length
            const { icon, tone } = look(id)
            return (
              <li key={id} className={`tone-${tone}`}>
                <button
                  type="button"
                  className={`sm-branch${selected === id ? ' selected' : ''}`}
                  aria-pressed={selected === id}
                  aria-label={`${shortLabel(label)}: ${own.map(stepText).join(', ')}`}
                  onClick={() => onSelect(id)}
                >
                  <span className="sm-branch-head"><span aria-hidden="true">{icon}</span>{shortLabel(label)}</span>
                  <span className="sm-branch-nodes">
                    {own.map((step) => (
                      <Node key={step.level} level={step.level} status={step.status} mastered={step.mastered} current={!!nextId && step.lessons.some(({ id: lessonId }) => lessonId === nextId)} />
                    ))}
                  </span>
                  <span className="sm-branch-count" aria-hidden="true">{done}/{own.length}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <ul className="sm-legend" aria-label="기호 설명">
        <li><Node level={1} status="open" /> 쉬움</li>
        <li><Node level={2} status="open" /> 보통</li>
        <li><Node level={3} status="open" /> 어려움</li>
        <li><Node level={1} status="progress" /> 진행 중</li>
        <li><Node level={1} status="done" /> 통과 ({passPercent}% 이상)</li>
        <li><Node level={1} status="done" mastered /> 익힘</li>
        <li><Node level={1} status="locked" /> 앞 단계 권장</li>
      </ul>
    </section>
  )
}

const zigzag = [50, 74, 50, 26]
const rowHeight = 104

function LessonPath({ categoryId, steps, nextId, onStart }: { categoryId: string; steps: PathStep[]; nextId?: string; onStart: (lesson: PathLesson) => void }) {
  const own = steps.filter((step) => step.categoryId === categoryId)
  const [picked, setPicked] = useState<string>()
  const lessons = own.flatMap(({ lessons: list }) => list)
  const active = lessons.find(({ id }) => id === picked) ?? lessons.find(({ id }) => id === nextId) ?? lessons.find(({ status }) => status !== 'done') ?? lessons[0]
  const label = categoryLabels.get(categoryId) ?? categoryId
  const { icon, tone } = look(categoryId)
  const offsets = own.map((_, index) => own.slice(0, index).reduce((sum, step) => sum + step.lessons.length, 0))

  return (
    <section className={`ui-card sm-path-card tone-${tone}`} aria-labelledby="sm-path-heading">
      <div className="sm-card-head">
        <h2 id="sm-path-heading"><span aria-hidden="true">{icon}</span> {shortLabel(label)} 경로</h2>
        <p className="ui-muted">레슨 하나는 10문항 이하예요. 동그라미를 누르면 아래에 레슨 정보가 나와요.</p>
      </div>
      {own.map((step, stepIndex) => {
        const points = step.lessons.map((_, index) => zigzag[(offsets[stepIndex] + index) % zigzag.length])
        const height = step.lessons.length * rowHeight
        const firstOpen = step.lessons.findIndex(({ status }) => status !== 'done')
        return (
          <div key={step.level} className="sm-level">
            <h3 className="sm-level-band">
              <span>{step.level}단계 · {levelLabel[step.level]} <span aria-hidden="true">{levelPips[step.level]}</span></span>
              <span className="sm-level-meta">{statusLabel[step.status]} · {step.tried}/{step.total}문항{step.tried ? ` · ${step.percent}%` : ''}</span>
            </h3>
            {step.status === 'locked' && <p className="sm-level-note">앞 단계를 {passPercent}% 이상으로 통과하면 이 단계를 권장해요. 지금 풀어도 괜찮아요.</p>}
            <div className="sm-lessons" style={{ height }}>
              <svg className="sm-lessons-line" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
                {points.slice(1).map((x, index) => {
                  const y1 = index * rowHeight + 36
                  const y2 = y1 + rowHeight
                  const done = firstOpen === -1 || index + 1 <= firstOpen
                  return <path key={index} className={done ? 'done' : undefined} d={`M ${points[index]} ${y1} C ${points[index]} ${y1 + 52}, ${x} ${y2 - 52}, ${x} ${y2}`} vectorEffect="non-scaling-stroke" />
                })}
              </svg>
              <ol aria-label={`${levelLabel[step.level]} 레슨`}>
                {step.lessons.map((lesson, index) => (
                  <li key={lesson.id} style={{ left: `${points[index]}%`, top: index * rowHeight }}>
                    <button
                      type="button"
                      className={`sm-lesson${active?.id === lesson.id ? ' picked' : ''}`}
                      aria-pressed={active?.id === lesson.id}
                      aria-label={`${levelLabel[step.level]} 레슨 ${lesson.number}, ${lesson.questionIds.length}문항, ${statusLabel[lesson.status]}${lesson.tried ? `, ${lesson.tried}문항 풂 ${lesson.percent}%` : ''}${lesson.id === nextId ? ', 다음 추천' : ''}`}
                      onClick={() => setPicked(lesson.id)}
                    >
                      <Node level={lesson.level} status={lesson.status} mastered={lesson.mastered} current={lesson.id === nextId}>
                        {lesson.status === 'done' ? (lesson.mastered ? '★' : '✓') : lesson.status === 'locked' ? '🔒' : lesson.number}
                      </Node>
                      {lesson.id === nextId && <span className="sm-here" aria-hidden="true">여기부터</span>}
                      <span className="sm-lesson-label" aria-hidden="true">레슨 {lesson.number}{lesson.tried ? ` · ${lesson.percent}%` : ''}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )
      })}
      {active && (
        <div className="sm-lesson-card" role="region" aria-label="고른 레슨">
          <div>
            <strong>{levelLabel[active.level]} · 레슨 {active.number}</strong>
            <p className="ui-muted">
              {active.questionIds.length}문항 · {active.tried ? `${active.tried}문항 풂 · 최근 득점률 ${active.percent}%` : '아직 안 풂'} · {statusLabel[active.status]}
            </p>
            {active.status === 'locked' && <p className="ui-muted">앞 단계를 먼저 하는 걸 권장해요.</p>}
          </div>
          <button type="button" className="ui-button" onClick={() => onStart(active)}>
            {active.status === 'locked' ? '그래도 풀기' : active.status === 'done' ? '다시 풀기' : active.tried ? '이어서 풀기' : '레슨 시작'} →
          </button>
        </div>
      )}
    </section>
  )
}

export default function StudyMapPage({ bank }: { bank: StudyBank }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [progress, setProgress] = useState<Map<string, QuestionProgress>>()

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    let alive = true
    void studyRepository.listStudyHistory().then(({ sessions, attempts }) => {
      const mockIds = new Set(sessions.filter(({ mode }) => mode === 'mock').map(({ id }) => id))
      const facts = toFacts(bank.practiceQuestions, attempts, mockIds)
      if (alive) setProgress(questionProgress(facts.map(({ question, points, maxPoints, at }) => ({ questionId: question.id, points, maxPoints, at }))))
    }).catch(() => { if (alive) setProgress(new Map()) })
    return () => { alive = false }
  }, [bank])

  const topicCategory = useMemo(() => new Map(bank.practiceTopics.map(({ id, categoryId }) => [id, categoryId])), [bank])
  const questionCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const { topicIds } of bank.practiceQuestions) for (const id of topicIds) counts.set(id, (counts.get(id) ?? 0) + 1)
    return counts
  }, [bank])
  const path = useMemo(() => buildStudyPath(
    bank.practiceQuestions.map(({ id, difficulty, topicIds }) => ({ id, difficulty, categoryId: topicCategory.get(topicIds[0]) ?? 'other' })),
    progress ?? new Map(),
    publishedCategories.map(({ id }) => id),
  ), [bank, progress, topicCategory])

  const selected = params.get('path') ?? path.next?.categoryId ?? publishedCategories[0].id
  const next = path.next
  const start = (lesson: PathLesson) => navigate(`/practice?n=${lesson.questionIds.length}&ids=${lesson.questionIds.map(encodeURIComponent).join(',')}`)
  const share = path.totals.questions ? Math.round(path.totals.tried / path.totals.questions * 100) : 0

  return (
    <Screen view="map">
      <div className="ui-page study-map">
        <Hero
          eyebrow="STUDY PATH · 쉬움 → 보통 → 어려움"
          title="학습 지도"
          headingRef={heading}
          aside={<ProgressRing onDark percent={share} label={`전체 ${path.totals.questions}문항 중 ${path.totals.tried}문항 풂`} center={`${share}%`} sub={`${path.totals.tried}/${path.totals.questions}문항`} />}
        >
          <p>분야마다 쉬움부터 어려움까지 단계를 따라가요. 무엇부터 할지 모르겠으면 아래 버튼만 누르세요.</p>
          {next && (
            <button type="button" className="ui-cta" onClick={() => start(next)} disabled={!progress}>
              이어서 풀기 · {shortLabel(categoryLabels.get(next.categoryId) ?? '')} {levelLabel[next.level]} 레슨 {next.number} →
            </button>
          )}
        </Hero>

        <StatTiles label="학습 지도 요약" items={[
          { value: `${path.totals.doneSteps}/${path.totals.steps}`, label: '통과한 단계', hint: `전 문항 풀고 ${passPercent}% 이상` },
          { value: path.totals.progressSteps, label: '진행 중 단계' },
          { value: `${path.totals.tried}/${path.totals.questions}`, label: '푼 문항' },
          { value: path.totals.tried ? `${path.totals.percent}%` : '—', label: '최근 득점률', hint: '문항별 마지막 풀이 기준' },
        ]} />

        <TreeOverview steps={path.steps} selected={selected} nextId={next?.id} onSelect={(id) => {
          const nextParams = new URLSearchParams(params)
          nextParams.set('path', id)
          setParams(nextParams, { replace: true })
          window.setTimeout(() => document.getElementById('sm-path-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
        }} />

        <LessonPath key={selected} categoryId={selected} steps={path.steps} nextId={next?.id} onStart={start} />

        <ConceptBrowser questionCounts={questionCounts} />

        <details className="ui-card sm-themes">
          <summary><strong>주제 묶음으로 풀기</strong> <span className="ui-muted">{publishedReviewGroups.length}개 묶음 · 공개 개념 {publishedConcepts.length}개</span></summary>
          <ul className="study-map-groups" role="list" aria-label="주제 묶음">
            {publishedReviewGroups.map(({ title, topicIds }) => (
              <li key={title}>
                <Link className="study-map-group" to={`/practice?n=20&topic=${topicIds.map(encodeURIComponent).join(',')}`}>
                  <span><strong>{title}</strong><span>{topicIds.length}개 개념 · 바로 풀기</span></span>
                  <span className="study-map-arrow" aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </Screen>
  )
}
