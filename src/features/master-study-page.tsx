import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Notice, Screen } from '../app/study-screen'
import { localMasterUrl, masterFormats, parseLocalMaster } from '../content/master-source'
import type { MasterQuestion } from '../content/master-source'
import '../styles/archive.css'
import '../styles/master-source.css'

const pageSize = 20
const normalize = (value: string) => value.normalize('NFC').toLowerCase()

function TextList({ values }: { values?: string[] }) {
  if (!values?.length) return null
  return <ol lang="en">{values.map((value, index) => <li key={index}>{value}</li>)}</ol>
}

function OptionGroup({ label, values }: { label: string; values?: string[] }) {
  if (!values?.length) return null
  return <section><h2 lang="ko">{label}</h2><TextList values={values} /></section>
}

function selected(values: string[] | undefined, indices: number[] | undefined) {
  return indices?.flatMap((index) => values?.[index] !== undefined ? [values[index]] : []) ?? []
}

function SourceAnswers({ question }: { question: MasterQuestion }) {
  const {
    options, answer, rows, conditionOptions, conditionAnswer, actionOptions, actionAnswer,
    monitorOptions, monitorAnswer, statements, blanks, answerValue, unit,
  } = question
  const answerGroups = [
    { label: question.type === 'ordered' ? '기록된 순서' : '기록된 선택', values: selected(options ?? statements, answer) },
    { label: '상태', values: selected(conditionOptions, conditionAnswer === undefined ? [] : [conditionAnswer]) },
    { label: '조치', values: selected(actionOptions, actionAnswer) },
    { label: '관찰 항목', values: selected(monitorOptions, monitorAnswer) },
    { label: '매트릭스', values: rows?.map(([prompt, value]) => `${prompt} → ${value}`) },
    { label: '빈칸', values: blanks?.flatMap(({ options, answer }) => selected(options, [answer])) },
  ].filter(({ values }) => values?.length)
  return (
    <details className="master-answer">
      <summary>자료에 기록된 정답과 해설</summary>
      <p className="archive-source">원본에 적힌 답과 해설입니다. 팀 검수 범위는 공개 창작 문항입니다.</p>
      {answerGroups.map(({ label, values }) => <OptionGroup key={label} label={label} values={values} />)}
      {answerValue !== undefined && <p>{answerValue}{unit ? ` ${unit}` : ''}</p>}
      {question.rationale && <p lang="en">{question.rationale}</p>}
    </details>
  )
}

function QuestionDetail({ question, back }: { question: MasterQuestion | undefined; back: string }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [question?.id])

  return (
    <article className="archive-panel archive-detail master-detail">
      <Link className="archive-back" to={{ search: back }}>목록으로</Link>
      <h1 ref={heading} tabIndex={-1}>{question ? `자료 문항 ${question.id}` : '자료 문항을 찾을 수 없어요.'}</h1>
      {question && (
        <>
          <p className="archive-source">{question.area} · {masterFormats[question.type]} · {question.difficulty}</p>
          {(question.case || question.step) && <p className="archive-source" lang="en">{[question.case, question.step].filter(Boolean).join(' · ')}</p>}
          <p className="master-stem" lang="en">{question.stem}</p>
          <div className="master-fields" lang="en">
            <OptionGroup label="선택지" values={question.options} />
            <OptionGroup label="매트릭스 항목" values={question.rows?.map(([prompt]) => prompt)} />
            <OptionGroup label="상태 선택지" values={question.conditionOptions} />
            <OptionGroup label="조치 선택지" values={question.actionOptions} />
            <OptionGroup label="관찰 선택지" values={question.monitorOptions} />
            <OptionGroup label="문장 항목" values={question.statements} />
            {question.blanks?.map(({ text, options }, index) => (
              <section key={index}>
                <h2 lang="ko">빈칸 {index + 1}</h2>
                <p>{text}</p>
                <TextList values={options} />
              </section>
            ))}
            {question.unit && <p lang="ko">답 단위 <span lang="en">{question.unit}</span></p>}
          </div>
          <SourceAnswers question={question} />
        </>
      )}
    </article>
  )
}

function searchText(question: MasterQuestion) {
  return normalize([
    question.id, question.stem, question.area, question.difficulty, question.case, question.step,
    question.rationale, ...question.tags, ...(question.options ?? []),
    ...(question.statements ?? []), ...(question.rows?.flat() ?? []),
    ...(question.conditionOptions ?? []), ...(question.actionOptions ?? []),
    ...(question.monitorOptions ?? []), ...(question.blanks?.flatMap(({ text, options }) => [text, ...options]) ?? []),
  ].filter((value) => value !== undefined).join(' '))
}

function MasterCatalog({ questions }: { questions: MasterQuestion[] }) {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const area = params.get('area') ?? ''
  const format = params.get('format') ?? ''
  const topic = params.get('item')
  const heading = useRef<HTMLHeadingElement>(null)
  const returningItem = useRef<number | null>(null)
  const returningScroll = useRef(0)
  const index = useMemo(() => questions.map((question) => ({ question, text: searchText(question) })), [questions])
  const areas = [...new Set(questions.map(({ area }) => area))].sort()
  const formats = [...new Set(questions.map(({ type }) => type))]
  const tokens = normalize(query).trim().split(/\s+/).filter(Boolean)
  const matches = index.filter(({ question, text }) =>
    (!area || question.area === area) && (!format || question.type === format) &&
    tokens.every((token) => text.includes(token)),
  )
  const pages = Math.max(1, Math.ceil(matches.length / pageSize))
  const rawPage = Number(params.get('page'))
  const page = Math.min(pages, Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1)
  const start = (page - 1) * pageSize
  const displayed = matches.slice(start, start + pageSize)
  const listParams = new URLSearchParams(params)
  listParams.delete('item')

  useLayoutEffect(() => {
    if (!topic && returningItem.current !== null) {
      window.document.getElementById(`master-question-${returningItem.current}`)?.focus({ preventScroll: true })
      window.scrollTo(0, returningScroll.current)
      returningItem.current = null
    }
  }, [topic])

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(listParams)
    next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  function move(page: number) {
    const next = new URLSearchParams(listParams)
    next.set('page', String(page))
    setParams(next)
    heading.current?.focus()
  }

  function questionLink(id: number) {
    const next = new URLSearchParams(listParams)
    next.set('item', String(id))
    return { search: next.toString() }
  }

  if (topic) {
    return <QuestionDetail question={questions.find(({ id }) => String(id) === topic)} back={listParams.toString()} />
  }

  return (
    <div className="archive-library master-source">
      <header className="archive-panel archive-hero">
        <Link className="archive-back" to="/sources">자료 현황</Link>
        <h1 ref={heading} tabIndex={-1}>문항 자료 찾기</h1>
        <p className="archive-source">로컬 Master HTML에 적힌 영어 문항, 답과 해설을 열람합니다. 팀 검수 범위는 공개 창작 문항입니다.</p>
        <div className="archive-toolbar">
          <label>문항 검색
            <input type="search" placeholder="키워드 또는 문항 번호" value={query} onChange={(event) => setFilter('q', event.target.value)} />
          </label>
          <label>분야
            <select value={area} onChange={(event) => setFilter('area', event.target.value)}>
              <option value="">전체 분야</option>
              {areas.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>형식
            <select value={format} onChange={(event) => setFilter('format', event.target.value)}>
              <option value="">전체 형식</option>
              {formats.map((value) => <option key={value} value={value}>{masterFormats[value]}</option>)}
            </select>
          </label>
        </div>
        <div className="archive-actions">
          <p role="status">전체 {questions.length}개 · 검색 결과 {matches.length}개</p>
          {(query || area || format) && (
            <button type="button" className="study-button study-button-secondary" onClick={() => setParams({}, { replace: true })}>
              필터 초기화
            </button>
          )}
        </div>
      </header>
      {displayed.length ? (
        <ul className="archive-card-list" role="list" aria-label="문항 자료 목록">
          {displayed.map(({ question }) => (
            <li key={question.id} className="archive-panel archive-card">
              <h2><Link
                id={`master-question-${question.id}`}
                to={questionLink(question.id)}
                onClick={() => {
                  returningItem.current = question.id
                  returningScroll.current = window.scrollY
                }}
              >문항 {question.id} 읽기</Link></h2>
              <p className="archive-source">{question.area} · {masterFormats[question.type]} · {question.difficulty}</p>
              <p className="master-preview" lang="en">{question.stem}</p>
            </li>
          ))}
        </ul>
      ) : <Notice>조건에 맞는 자료 문항이 없어요.</Notice>}
      {pages > 1 && (
        <nav className="master-pagination" aria-label="자료 목록 페이지">
          <button type="button" className="study-button study-button-secondary" disabled={page === 1} onClick={() => move(page - 1)}>이전 목록</button>
          <span role="status">{page} / {pages}쪽</span>
          <button type="button" className="study-button study-button-secondary" disabled={page === pages} onClick={() => move(page + 1)}>다음 목록</button>
        </nav>
      )}
    </div>
  )
}

type LoadState = { status: 'loading' | 'missing' | 'error' } | { status: 'ready'; questions: MasterQuestion[] }

export default function MasterStudyPage() {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const controller = new AbortController()
    async function load() {
      const response = await fetch(localMasterUrl, { cache: 'no-store', signal: controller.signal })
      if (response.status === 404 || (response.ok && !response.headers.get('content-type')?.includes('application/json'))) {
        if (!controller.signal.aborted) setState({ status: 'missing' })
        return
      }
      if (!response.ok) throw new Error('Local Master source unavailable')
      const questions = parseLocalMaster(await response.json())
      if (!controller.signal.aborted) setState({ status: 'ready', questions })
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setState({ status: 'error' })
    })
    return () => controller.abort()
  }, [retry])

  return (
    <Screen view="sources">
      {!import.meta.env.DEV || state.status === 'missing' ? (
        <Notice>문항 자료는 Master HTML이 있는 로컬 개발 환경에서 열 수 있어요. <Link to="/sources">자료 현황</Link></Notice>
      ) : state.status === 'ready' ? (
        <MasterCatalog questions={state.questions} />
      ) : state.status === 'error' ? (
        <Notice onRetry={() => {
          setState({ status: 'loading' })
          setRetry((count) => count + 1)
        }}>로컬 문항 자료 형식을 확인해 주세요.</Notice>
      ) : <Notice>문항 자료를 불러오는 중입니다.</Notice>}
    </Screen>
  )
}
