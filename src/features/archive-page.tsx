import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import type { RefObject } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Screen } from '../app/study-screen'
import { useArchive } from '../content/archive'
import '../styles/archive.css'

type Archive = NonNullable<ReturnType<typeof useArchive>['archive']>
type ArchiveTopic = Archive['topics'][number]
type ArchiveRuns = ArchiveTopic['paragraphs']

const unknownDate = 'unknown'
const overviewView = 'overview'
const normalize = (text: string) => text.normalize('NFC').toLowerCase()

function subscribeToScroll(notify: () => void) {
  window.addEventListener('scroll', notify, { passive: true })
  return () => window.removeEventListener('scroll', notify)
}

const scrolledPastArchiveTop = () => window.scrollY > 360

function BackToTop({ heading }: { heading: RefObject<HTMLHeadingElement | null> }) {
  const visible = useSyncExternalStore(subscribeToScroll, scrolledPastArchiveTop, () => false)
  if (!visible) return null

  return (
    <button
      className="study-button archive-to-top"
      type="button"
      onClick={() => {
        heading.current?.focus({ preventScroll: true })
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' })
      }}
    >
      <span aria-hidden="true">↑</span> 맨 위로
    </button>
  )
}

function archiveTopicText(topic: ArchiveTopic) {
  return normalize([
    topic.title, topic.englishTitle, topic.tag, topic.summary,
  ].join('\n'))
}

function Paragraphs({ paragraphs }: { paragraphs: ArchiveRuns }) {
  return paragraphs.map((runs, index) => (
    <p key={index}>{runs.map(({ text, bold }, runIndex) => bold ? <strong key={runIndex}>{text}</strong> : text)}</p>
  ))
}

function TopicContent({ topic, overview = false }: { topic: ArchiveTopic; overview?: boolean }) {
  const Heading = overview ? 'h4' : 'h2'
  return (
    <div className="archive-topic-content">
      {topic.reference && <Heading>핵심 정리</Heading>}
      <Paragraphs paragraphs={topic.paragraphs} />
      {topic.situations.length > 0 && (
        <div className="archive-topic-note">
          <Heading>출제 상황 메모</Heading>
          <Paragraphs paragraphs={topic.situations} />
        </div>
      )}
      {topic.notes.length > 0 && (
        <div className="archive-topic-note">
          <Heading>추가 메모</Heading>
          <Paragraphs paragraphs={topic.notes} />
        </div>
      )}
      {topic.occurrences.length > 0 && (
        <div className="archive-topic-dates">
          <Heading>자료에 기록된 날짜</Heading>
          <ul>
            {topic.occurrences.map(({ raw, date }, index) => {
              const position = date ? raw.indexOf(date) : -1
              return (
                <li key={index}>
                  {date && position >= 0 ? (
                    <>{raw.slice(0, position)}<time dateTime={date}>{date}</time>{raw.slice(position + date.length)}</>
                  ) : (
                    <><span>{raw}</span>{date ? <> · <time dateTime={date}>{date}</time></> : ' · 날짜 미확인'}</>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

function OccurrenceSummary({ occurrences }: { occurrences: Archive['topics'][number]['occurrences'] }) {
  if (!occurrences.length) return null
  const dates = [...new Set(occurrences.flatMap(({ date }) => date ? [date] : []))].sort().reverse()
  const undated = occurrences.filter(({ date }) => !date).length
  return (
    <p className="archive-card-dates">
      <span>자료 기록 {occurrences.length}회</span>
      {dates.map((date) => <time key={date} dateTime={date}>{date}</time>)}
      {undated > 0 && <span>날짜 미확인 {undated}</span>}
    </p>
  )
}

function ArchiveContent({ archive, isLocal }: { archive: Archive; isLocal: boolean }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const heading = useRef<HTMLHeadingElement>(null)
  const listPosition = useRef<{ id: string; scrollY: number } | null>(null)
  const query = params.get('q') ?? ''
  const categoryId = params.get('category') ?? ''
  const dateFilter = params.get('date') ?? ''
  const isOverview = params.get('view') === overviewView
  const topicId = params.get('topic') ?? ''
  const selectedTopic = archive.topics.find(({ id }) => id === topicId)
  const listParams = new URLSearchParams(params)
  listParams.delete('topic')
  const listLink = { search: listParams.toString() }

  const { index, dates, hasUnknown } = useMemo(() => {
    const index = archive.topics.map((topic) => ({ topic, searchable: archiveTopicText(topic) }))
    const occurrences = archive.topics.flatMap(({ occurrences }) => occurrences)
    const dates = [...new Set(occurrences.flatMap(({ date }) => date ? [date] : []))].sort().reverse()
    return { index, dates, hasUnknown: occurrences.some(({ date }) => !date) || archive.topics.some((topic) => !topic.occurrences.length) }
  }, [archive.topics])

  const tokens = normalize(query).trim().split(/\s+/).filter(Boolean)
  const matching = index.filter(({ topic, searchable }) =>
    (!categoryId || topic.categoryId === categoryId) &&
    (!dateFilter || topic.occurrences.some(({ date }) => (date ?? unknownDate) === dateFilter) ||
      (dateFilter === unknownDate && !topic.occurrences.length)) &&
    tokens.every((token) => searchable.includes(token)),
  )

  useLayoutEffect(() => {
    if (topicId) {
      window.scrollTo(0, 0)
      heading.current?.focus({ preventScroll: true })
      return
    }
    if (listPosition.current) {
      const { id, scrollY } = listPosition.current
      document.getElementById(`archive-topic-link-${id}`)?.focus({ preventScroll: true })
      window.scrollTo(0, scrollY)
      listPosition.current = null
      return
    }
    heading.current?.focus({ preventScroll: true })
  }, [topicId])

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  function topicLink(id: string) {
    const next = new URLSearchParams(listParams)
    next.set('topic', id)
    return { search: next.toString() }
  }

  function clearFilters() {
    const next = new URLSearchParams()
    if (isOverview) next.set('view', overviewView)
    if (params.get('scope') === 'public') next.set('scope', 'public')
    setParams(next, { replace: true })
  }

  if (topicId) {
    const category = archive.categories.find(({ id }) => id === selectedTopic?.categoryId)
    return (
      <article className="archive-detail archive-panel">
        <Link
          className="archive-back"
          to={listLink}
          onClick={(event) => {
            if (location.state?.archiveList && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
              event.preventDefault()
              navigate(-1)
            }
          }}
        >
          <span aria-hidden="true">←</span> 목록으로
        </Link>
        {selectedTopic ? (
          <>
            <p className="archive-topic-tag">{[category?.label, selectedTopic.tag].filter(Boolean).join(' · ')}</p>
            <h1 ref={heading} tabIndex={-1}>{selectedTopic.title}</h1>
            {selectedTopic.englishTitle && <p className="archive-topic-english" lang="en">{selectedTopic.englishTitle}</p>}
            <TopicContent topic={selectedTopic} />
            {!selectedTopic.occurrences.length && <p className="archive-source">기록 날짜 미확인</p>}
            <section className="archive-topic-source" aria-label="자료 출처">
              <h2>자료 출처</h2>
              <p>{selectedTopic.reference
                ? <a href={selectedTopic.reference.url} target="_blank" rel="noreferrer">{selectedTopic.reference.label}</a>
                : archive.source.title}</p>
              {category && <p>{category.label} · {archive.topics.filter(({ categoryId }) => categoryId === category.id).findIndex(({ id }) => id === selectedTopic.id) + 1}번째 카드</p>}
            </section>
            {!isLocal && <Link className="study-button study-button-secondary" to={`/practice?topic=${encodeURIComponent(selectedTopic.id)}`}>관련 문제 풀기</Link>}
          </>
        ) : <h1 ref={heading} tabIndex={-1}>학습 주제를 찾을 수 없습니다.</h1>}
        <BackToTop heading={heading} />
      </article>
    )
  }

  return (
    <div className="archive-library">
      <header className="archive-hero archive-panel">
        <h1 ref={heading} tabIndex={-1}>학습 아카이브</h1>
        <p className="archive-source">{isLocal ? '원본 HTML 개념 정리' : archive.source.title}</p>
        <div className="archive-toolbar">
          <label className="archive-search">
            아카이브 검색
            <input type="search" value={query} onChange={(event) => setFilter('q', event.currentTarget.value)} placeholder="한국어 또는 영어로 검색" />
          </label>
          <label>
            분야
            <select value={categoryId} onChange={(event) => setFilter('category', event.currentTarget.value)}>
              <option value="">전체 분야</option>
              {archive.categories.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label>
            기록 날짜
            <select value={dateFilter} onChange={(event) => setFilter('date', event.currentTarget.value)}>
              <option value="">전체 날짜</option>
              {dates.map((date) => <option key={date} value={date}>{date}</option>)}
              {hasUnknown && <option value={unknownDate}>날짜 미확인</option>}
            </select>
          </label>
        </div>
        <div className="archive-actions">
          <p role="status">{matching.length}개 학습 주제</p>
          <div className="study-actions">
            {(query || categoryId || dateFilter) && <button type="button" className="study-button study-button-secondary" onClick={clearFilters}>필터 초기화</button>}
            <button
              type="button"
              className="study-button study-button-secondary archive-overview-toggle"
              aria-pressed={isOverview}
              onClick={() => setFilter('view', isOverview ? '' : overviewView)}
            >
              한눈에 보기
            </button>
          </div>
        </div>
        {!categoryId && (!query && !dateFilter) && (
          <nav className="archive-jump" aria-label="분야 바로가기">
            {archive.categories.map(({ id, label }) => (
              <button key={id} type="button" onClick={() => {
                const target = document.getElementById(`archive-group-${id}`)
                target?.focus({ preventScroll: true })
                target?.scrollIntoView({ block: 'start' })
              }}>{label.replace(/\s+\([^()]+\)$/, '')}</button>
            ))}
          </nav>
        )}
      </header>

      {matching.length === 0 && <p className="study-empty archive-empty">조건에 맞는 학습 주제가 없습니다.</p>}
      {archive.categories.map(({ id, label }) => {
        const topics = matching.filter(({ topic }) => topic.categoryId === id)
        if (topics.length === 0 && (query || categoryId || dateFilter)) return null
        return (
          <section className="archive-group" key={id} aria-labelledby={`archive-group-${id}`}>
            <div className="archive-group-heading">
              <h2 id={`archive-group-${id}`} tabIndex={-1}>{label}</h2>
              <span>{topics.length}개</span>
            </div>
            <ul className="archive-card-list" role="list">
              {topics.map(({ topic }) => (
                <li className={`archive-panel archive-card${isOverview ? '' : ' archive-card-compact'}`} key={topic.id}>
                  {topic.tag && <p className="archive-topic-tag">{topic.tag}</p>}
                  <h3>
                    <Link
                      id={`archive-topic-link-${topic.id}`}
                      to={topicLink(topic.id)}
                      state={{ archiveList: true }}
                      onClick={() => { listPosition.current = { id: topic.id, scrollY: window.scrollY } }}
                    >
                      {topic.title}
                    </Link>
                  </h3>
                  {topic.englishTitle && <p className="archive-topic-english" lang="en">{topic.englishTitle}</p>}
                  {isOverview ? <TopicContent topic={topic} overview /> : <p className="archive-card-summary">{topic.summary}</p>}
                  {!isOverview && <OccurrenceSummary occurrences={topic.occurrences} />}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      <BackToTop heading={heading} />
    </div>
  )
}

export default function ArchivePage() {
  const [params] = useSearchParams()
  const { archive, error, loading, isLocal } = useArchive(params.get('scope') === 'public')

  return (
    <Screen view="archive">
      {archive ? <>
        {error && <p className="study-status" role="status">{error}</p>}
        <ArchiveContent archive={archive} isLocal={isLocal} />
      </> : (
        <section className="archive-panel archive-hero">
          <h1>학습 아카이브</h1>
          {error ? <p role="alert">{error}</p> : <p role="status">{loading ? '학습 아카이브를 불러오는 중입니다.' : '표시할 학습 자료가 없습니다.'}</p>}
        </section>
      )}
    </Screen>
  )
}
