import { useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Screen } from '../app/study-screen'
import { fetchEnvelope, forgetVault, openVault, rememberedVault, rememberVault } from '../content/past-exams-vault'
import type { PastExamVault, PastTopic, RecallItem, RichParagraph } from '../content/past-exams-vault'
import { dayCount, heatLevel, indexByDay, isValidDay, monthCells, neighborDay, shiftDate } from '../domain/past-calendar'
import type { CalendarIndex } from '../domain/past-calendar'
import { monthLabel } from '../domain/past-exams'
import '../styles/past-exams.css'

type Index = CalendarIndex<PastTopic, RecallItem>
type View = 'calendar' | 'category' | 'recalls'
type Scale = 'year' | 'month' | 'day'

const weekdays = ['일', '월', '화', '수', '목', '금', '토']
const categoryLook: Record<string, { icon: string; tone: string }> = {
  'cat-med': { icon: '🫀', tone: 'teal' },
  'cat-peds': { icon: '🧸', tone: 'pink' },
  'cat-mat': { icon: '🤰', tone: 'purple' },
  'cat-psych': { icon: '🧠', tone: 'blue' },
  'cat-fund': { icon: '🛡️', tone: 'green' },
  'cat-pharm': { icon: '💊', tone: 'amber' },
  'cat-mgmt': { icon: '📋', tone: 'orange' },
  'cat-comm': { icon: '🏘️', tone: 'cyan' },
}
const look = (categoryId: string) => categoryLook[categoryId] ?? { icon: '📁', tone: 'slate' }
const shortLabel = (label: string) => label.replace(/\s*\(.*\)$/, '')

function longDay(date: string) {
  return new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}
function shortDay(date: string) {
  return new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}

const searchLink = (text: string) => `/?q=${encodeURIComponent(text.replace(/^Q\d+\s*/, '').slice(0, 30))}`

function LockScreen({ onOpen }: { onOpen: (vault: PastExamVault) => void }) {
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const input = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!password.trim() || busy) return
    setBusy(true)
    setError(undefined)
    try {
      const vault = await openVault(await fetchEnvelope(), password)
      rememberVault(vault)
      setPassword('')
      onOpen(vault)
    } catch (reason) {
      const code = reason instanceof Error ? reason.message : ''
      console.error('Past exams unlock failed', reason)
      setError(code === 'wrong-password' ? '비밀번호가 맞지 않아요. 대소문자와 하이픈(-)까지 확인해 주세요.'
        : code === 'network' || reason instanceof TypeError && /fetch|network|load/i.test(code) ? '기출 자료 파일을 받지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'
        : code === 'no-crypto' || code === 'old-browser' ? '이 브라우저는 암호 해제를 지원하지 않아요. 브라우저(또는 iOS)를 최신 버전으로 업데이트해 주세요.'
        : `기출 자료를 열지 못했어요. 새로고침한 뒤 다시 시도해 주세요. (오류: ${reason instanceof Error ? reason.name : '알 수 없음'})`)
      input.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="pe-lock" onSubmit={(event) => { void submit(event) }} aria-labelledby="past-lock-heading">
      <div className="pe-lock-icon" aria-hidden="true">🔒</div>
      <h2 id="past-lock-heading">비밀번호로 잠겨 있어요</h2>
      <p>기출 복기 자료는 암호화되어 있어요. 비밀번호를 넣으면 이 기기 화면에서만 풀어서 보여 줘요. 비밀번호는 저장하지 않고, 새로고침하거나 잠그면 다시 물어봐요.</p>
      <label htmlFor="past-password">비밀번호</label>
      <div className="pe-lock-row">
        <input
          id="past-password" ref={input} type={show ? 'text' : 'password'} autoComplete="current-password"
          value={password} onChange={(event) => setPassword(event.target.value)} aria-invalid={!!error} aria-describedby={error ? 'past-lock-error' : undefined}
          autoCapitalize="none" spellCheck={false} placeholder="xxxx-xxxx-xxxx-xxxx"
        />
        <button type="button" className="pe-ghost" aria-pressed={show} onClick={() => setShow((value) => !value)}>{show ? '숨기기' : '보기'}</button>
      </div>
      {error && <p id="past-lock-error" className="pe-lock-error" role="alert">{error}</p>}
      <button className="pe-primary" type="submit" disabled={busy || !password.trim()}>{busy ? '여는 중…' : '열기'}</button>
      <p className="pe-lock-note">NCSBN 응시자 규정상 실제 시험 문항은 공개적으로 공유하면 안 돼요. 비밀번호를 다른 사람에게 알려 주지 마세요.</p>
    </form>
  )
}

function Rich({ paragraphs }: { paragraphs: RichParagraph[] }) {
  return <>{paragraphs.map((runs, index) => <p key={index}>{runs.map((run, at) => run.bold ? <strong key={at}>{run.text}</strong> : <span key={at}>{run.text}</span>)}</p>)}</>
}

function TopicCard({ topic, category, onDay, currentDay }: { topic: PastTopic; category: string; onDay: (date: string) => void; currentDay?: string }) {
  const { tone } = look(topic.categoryId)
  const dated = topic.occurrences.filter(({ date }) => isValidDay(date))
  return (
    <article className={`pe-card tone-${tone}`}>
      <header className="pe-card-head">
        <span className="pe-tag">{topic.tag || shortLabel(category)}</span>
        <div>
          <h3>{topic.title}</h3>
          {topic.englishTitle && <p className="pe-en" lang="en">{topic.englishTitle}</p>}
        </div>
      </header>
      <div className="pe-card-body">
        {topic.situations && topic.situations.length > 0 && (
          <aside className="pe-callout"><strong className="pe-callout-title">출제 상황</strong><Rich paragraphs={topic.situations} /></aside>
        )}
        {topic.paragraphs?.length ? <Rich paragraphs={topic.paragraphs} /> : topic.summary && <p>{topic.summary}</p>}
        {topic.notes && topic.notes.length > 0 && <aside className="pe-callout pe-callout-warn"><Rich paragraphs={topic.notes} /></aside>}
      </div>
      <footer className="pe-card-foot">
        {dated.length > 0 && (
          <ul className="pe-occurrences" aria-label="출제된 날">
            {dated.map(({ raw, date }, index) => (
              <li key={`${raw}-${index}`}>
                <button type="button" className={date === currentDay ? 'current' : undefined} onClick={() => onDay(date as string)} aria-label={`${raw} 달력에서 보기`}>{raw}</button>
              </li>
            ))}
          </ul>
        )}
        <Link className="pe-find" to={searchLink(topic.englishTitle || topic.title)}>관련 문제 찾기 →</Link>
      </footer>
    </article>
  )
}

function RecallList({ items }: { items: RecallItem[] }) {
  const bySource = new Map<string, RecallItem[]>()
  for (const item of items) bySource.set(item.source, [...bySource.get(item.source) ?? [], item])
  return (
    <>
      {[...bySource].map(([source, list]) => (
        <div key={source} className="pe-recalls">
          <h4>{source}{list[0].place ? ` · ${list[0].place}` : ''} <span>{list.length}개</span></h4>
          <ul>
            {list.map((item) => (
              <li key={item.id}>
                <span className="pe-recall-cat">{item.category}</span>
                <span className="pe-recall-title">{item.title}</span>
                <Link to={searchLink(item.title)} aria-label={`${item.title} 관련 문제 찾기`}>문제 찾기</Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  )
}

function Segmented<T extends string>({ label, value, options, onChange, name }: { label: string; name: string; value: T; options: readonly (readonly [T, ReactNode])[]; onChange: (value: T) => void }) {
  return (
    <div className="pe-segmented" role="radiogroup" aria-label={label}>
      {options.map(([id, text]) => (
        <label key={id} className={value === id ? 'active' : undefined}>
          <input type="radio" name={name} checked={value === id} onChange={() => onChange(id)} />{text}
        </label>
      ))}
    </div>
  )
}

function MonthGrid({ year, month, index, selected, max, onPick, compact = false }: {
  year: number; month: number; index: Index; selected: string; max: number; onPick: (date: string) => void; compact?: boolean
}) {
  const cells = monthCells(year, month)
  return (
    <div className={compact ? 'pe-grid pe-grid-mini' : 'pe-grid'} role="grid" aria-label={`${year}년 ${month}월 달력`}>
      <div role="row" className="pe-grid-row pe-grid-weekdays">
        {weekdays.map((day) => <span role="columnheader" key={day} aria-label={`${day}요일`}>{day}</span>)}
      </div>
      {Array.from({ length: cells.length / 7 }, (_, week) => (
        <div role="row" className="pe-grid-row" key={week}>
          {cells.slice(week * 7, week * 7 + 7).map((date, column) => {
            if (!date) return <span role="gridcell" key={column} className="pe-cell pe-cell-empty" />
            const records = index.days.get(date)
            const count = dayCount(records)
            const label = `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일${count ? ` · 주제 ${records?.topics.length ?? 0}개 · 복기 ${records?.recalls.length ?? 0}개` : ' · 기록 없음'}`
            return (
              <span role="gridcell" key={date} aria-selected={date === selected}>
                <button
                  type="button" aria-label={label} title={label}
                  className={`pe-cell heat-${heatLevel(count, max)}${date === selected ? ' selected' : ''}${count ? ' has' : ''}`}
                  onClick={() => onPick(date)}
                >
                  <span className="pe-cell-day">{Number(date.slice(8))}</span>
                  {!compact && count > 0 && (
                    <span className="pe-cell-counts" aria-hidden="true">
                      {records && records.topics.length > 0 && <span className="t">{records.topics.length}</span>}
                      {records && records.recalls.length > 0 && <span className="r">{records.recalls.length}</span>}
                    </span>
                  )}
                </button>
              </span>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function DayDetail({ date, index, categories, onDay }: { date: string; index: Index; categories: Map<string, string>; onDay: (date: string) => void }) {
  const records = index.days.get(date)
  const previous = neighborDay(index.recordDays, date, -1)
  const next = neighborDay(index.recordDays, date, 1)
  return (
    <section className="pe-day" aria-labelledby="pe-day-heading">
      <div className="pe-day-head">
        <button type="button" className="pe-ghost" disabled={!previous} onClick={() => previous && onDay(previous)} aria-label={previous ? `이전 기록일 ${shortDay(previous)}` : '이전 기록일 없음'}>‹ {previous ? shortDay(previous) : '이전'}</button>
        <div>
          <h2 id="pe-day-heading">{longDay(date)}</h2>
          <p>{records ? `주제 ${records.topics.length}개 · 복기 ${records.recalls.length}개` : '이 날은 기록이 없어요.'}</p>
        </div>
        <button type="button" className="pe-ghost" disabled={!next} onClick={() => next && onDay(next)} aria-label={next ? `다음 기록일 ${shortDay(next)}` : '다음 기록일 없음'}>{next ? shortDay(next) : '다음'} ›</button>
      </div>
      {records && records.topics.length > 0 && (
        <div className="pe-cards">
          {records.topics.map((topic) => <TopicCard key={topic.id} topic={topic} category={categories.get(topic.categoryId) ?? topic.categoryId} onDay={onDay} currentDay={date} />)}
        </div>
      )}
      {records && records.recalls.length > 0 && (
        <div className="pe-panel"><h3 className="pe-sub">복기 글 <span>{records.recalls.length}개</span></h3><RecallList items={records.recalls} /></div>
      )}
      {!records && (previous || next) && <p className="pe-muted">‹ › 버튼으로 가까운 기록일로 이동할 수 있어요.</p>}
    </section>
  )
}

function YearView({ year, index, selected, max, onPick, onMonth }: { year: number; index: Index; selected: string; max: number; onPick: (date: string) => void; onMonth: (date: string) => void }) {
  const total = index.recordDays.filter((day) => day.startsWith(`${year}-`)).reduce((sum, day) => sum + dayCount(index.days.get(day)), 0)
  return (
    <section aria-label={`${year}년`} className="pe-year">
      <p className="pe-muted">{year}년 기록 {total}개 · 칸이 진할수록 그날 기록이 많아요. 날짜를 누르면 그날을 봐요.</p>
      <div className="pe-year-grid">
        {Array.from({ length: 12 }, (_, at) => {
          const month = at + 1
          const key = `${year}-${String(month).padStart(2, '0')}`
          const count = index.recordDays.filter((day) => day.startsWith(key)).reduce((sum, day) => sum + dayCount(index.days.get(day)), 0) + (index.monthOnly.get(key)?.length ?? 0)
          return (
            <div key={month} className={`pe-mini${count ? ' has' : ''}`}>
              <button type="button" className="pe-mini-title" onClick={() => onMonth(`${key}-01`)}>{month}월 <span>{count ? `${count}개` : ''}</span></button>
              <MonthGrid compact year={year} month={month} index={index} selected={selected} max={max} onPick={onPick} />
            </div>
          )
        })}
      </div>
    </section>
  )
}

function CategoryView({ topics, categories, onDay }: { topics: PastTopic[]; categories: PastExamVault['categories']; onDay: (date: string) => void }) {
  const groups = categories.map((category) => ({
    ...category,
    topics: topics.filter(({ categoryId }) => categoryId === category.id)
      .sort((left, right) => latest(right).localeCompare(latest(left))),
  })).filter(({ topics: list }) => list.length)
  const labels = new Map(categories.map(({ id, label }) => [id, label]))
  if (!groups.length) return <p className="pe-empty">검색어에 맞는 주제가 없어요.</p>
  return (
    <>
      <nav className="pe-chips" aria-label="분야로 이동">
        {groups.map(({ id, label, topics: list }) => (
          <button key={id} type="button" className={`tone-${look(id).tone}`} onClick={() => document.getElementById(`pe-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            <span aria-hidden="true">{look(id).icon}</span> {shortLabel(label)} <span className="pe-chip-count">{list.length}</span>
          </button>
        ))}
      </nav>
      {groups.map(({ id, label, topics: list }) => (
        <section key={id} id={`pe-${id}`} className="pe-section" aria-label={label}>
          <h2 className={`pe-section-head tone-${look(id).tone}`}>
            <span className="pe-section-icon" aria-hidden="true">{look(id).icon}</span>{label}<span className="pe-section-count">{list.length}</span>
          </h2>
          <div className="pe-cards">{list.map((topic) => <TopicCard key={topic.id} topic={topic} category={labels.get(id) ?? id} onDay={onDay} />)}</div>
        </section>
      ))}
    </>
  )
}

function latest(topic: PastTopic) {
  return topic.occurrences.map(({ date }) => date ?? '').sort().at(-1) ?? ''
}

function RecallsView({ items }: { items: RecallItem[] }) {
  if (!items.length) return <p className="pe-empty">검색어에 맞는 복기 항목이 없어요.</p>
  const byDate = new Map<string, RecallItem[]>()
  for (const item of items) byDate.set(item.date ?? '', [...byDate.get(item.date ?? '') ?? [], item])
  const dates = [...byDate.keys()].sort((left, right) => right.localeCompare(left))
  const months = new Map<string, string[]>()
  for (const date of dates) months.set(date.slice(0, 7), [...months.get(date.slice(0, 7)) ?? [], date])
  return (
    <>
      {[...months].map(([month, list], monthIndex) => (
        <section key={month || 'none'} className="pe-section" aria-label={month ? monthLabel(month) : '날짜 미확인'}>
          <h2 className="pe-section-head tone-amber"><span className="pe-section-icon" aria-hidden="true">🗓️</span>{month ? monthLabel(month) : '날짜 미확인'}<span className="pe-section-count">{list.reduce((sum, date) => sum + (byDate.get(date)?.length ?? 0), 0)}</span></h2>
          {list.map((date, dateIndex) => (
            <details key={date || 'none'} className="pe-panel pe-fold" open={monthIndex === 0 && dateIndex === 0}>
              <summary><strong>{isValidDay(date) ? longDay(date) : date ? `${monthLabel(date)} (날짜 미상)` : '날짜 미확인'}</strong><span>{byDate.get(date)?.length}개</span></summary>
              <RecallList items={byDate.get(date) ?? []} />
            </details>
          ))}
        </section>
      ))}
    </>
  )
}

function VaultView({ vault, onLock }: { vault: PastExamVault; onLock: () => void }) {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const categories = useMemo(() => new Map(vault.categories.map(({ id, label }) => [id, label])), [vault])
  const topics = useMemo(() => vault.topics.filter((topic) => !needle
    || `${topic.title} ${topic.englishTitle} ${topic.tag ?? ''} ${topic.summary}`.toLowerCase().includes(needle)), [vault, needle])
  const recalls = useMemo(() => vault.recalls.filter((item) => !needle
    || `${item.title} ${item.category}`.toLowerCase().includes(needle)), [vault, needle])
  const index = useMemo(() => indexByDay(topics, recalls), [topics, recalls])
  const fullIndex = useMemo(() => indexByDay(vault.topics, vault.recalls), [vault])
  const max = useMemo(() => Math.max(1, ...[...index.days.values()].map(dayCount)), [index])

  const view: View = params.get('view') === 'category' || params.get('view') === 'recalls' ? params.get('view') as View : 'calendar'
  const scale: Scale = params.get('scale') === 'year' || params.get('scale') === 'day' ? params.get('scale') as Scale : 'month'
  const latestDay = fullIndex.recordDays.at(-1) ?? new Date().toISOString().slice(0, 10)
  const date = isValidDay(params.get('date')) ? params.get('date') as string : latestDay
  const [year, month] = date.split('-').map(Number)

  function go(next: { view?: View; scale?: Scale; date?: string }) {
    const merged = { view, scale, date, ...next }
    setParams({ view: merged.view, scale: merged.scale, date: merged.date }, { replace: true })
  }
  const pickDay = (day: string) => go({ view: 'calendar', scale: scale === 'year' ? 'day' : scale, date: day })
  const showDay = (day: string) => { go({ view: 'calendar', scale: 'day', date: day }); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const step = (direction: -1 | 1) => scale === 'day'
    ? go({ date: neighborDay(index.recordDays, date, direction) ?? date })
    : go({ date: shiftDate(date, direction * (scale === 'year' ? 12 : 1)) })

  const monthKey = date.slice(0, 7)
  const monthTotal = index.recordDays.filter((day) => day.startsWith(monthKey)).reduce((sum, day) => sum + dayCount(index.days.get(day)), 0)
  const matchDays = needle ? index.recordDays.slice().reverse() : []
  const undatedCount = index.undated.topics.length + index.undated.recalls.length

  return (
    <>
      <div className="pe-stats">
        <span><strong>{fullIndex.recordDays.length}</strong>시험일</span>
        <span><strong>{vault.topics.length}</strong>주제</span>
        <span><strong>{vault.recalls.length}</strong>복기</span>
        <button type="button" className="pe-ghost pe-lock-button" onClick={onLock}><span aria-hidden="true">🔒</span> 잠그기</button>
      </div>

      <div className="pe-toolbar">
        <label className="pe-search">
          <span className="study-visually-hidden">기출 검색</span>
          <span aria-hidden="true">🔎</span>
          <input type="search" placeholder="주제·약물·질환 검색 (예: 디곡신, HELLP)" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <div className="past-view-tabs">
          <Segmented label="보기 방식" name="past-view" value={view} onChange={(value) => go({ view: value })} options={[
            ['calendar', <><span aria-hidden="true">📅 </span>달력</>],
            ['category', <><span aria-hidden="true">🗂️ </span>분야별 ({topics.length})</>],
            ['recalls', <><span aria-hidden="true">📝 </span>복기 글 ({recalls.length})</>],
          ] as const} />
        </div>
      </div>

      {view === 'calendar' && (
        <>
          <div className="pe-calendar-bar">
            <Segmented label="달력 단위" name="past-scale" value={scale} onChange={(value) => go({ scale: value })} options={[['year', '년'], ['month', '월'], ['day', '일']] as const} />
            <div className="pe-nav">
              <button type="button" className="pe-icon" onClick={() => step(-1)} aria-label={scale === 'year' ? '이전 해' : scale === 'month' ? '이전 달' : '이전 기록일'}>‹</button>
              <strong className="pe-nav-title" aria-live="polite">{scale === 'year' ? `${year}년` : scale === 'month' ? `${year}년 ${month}월` : shortDay(date)}</strong>
              <button type="button" className="pe-icon" onClick={() => step(1)} aria-label={scale === 'year' ? '다음 해' : scale === 'month' ? '다음 달' : '다음 기록일'}>›</button>
            </div>
            <label className="pe-date">
              <span>날짜 고르기</span>
              <input type="date" value={date} min="2020-01-01" max="2035-12-31" onChange={(event) => { if (isValidDay(event.target.value)) go({ date: event.target.value }) }} />
            </label>
            <button type="button" className="pe-ghost" onClick={() => go({ date: latestDay, scale: 'day' })}>최근 기록일</button>
          </div>

          {needle && (
            <div className="pe-panel pe-matches">
              <strong>‘{query.trim()}’ 기록이 있는 날 {matchDays.length}일</strong>
              {matchDays.length > 0 && (
                <ul>{matchDays.map((day) => <li key={day}><button type="button" className={day === date ? 'current' : undefined} onClick={() => go({ scale: 'day', date: day })}>{shortDay(day)} · {dayCount(index.days.get(day))}</button></li>)}</ul>
              )}
            </div>
          )}

          {scale === 'year' && <YearView year={year} index={index} selected={date} max={max} onPick={pickDay} onMonth={(day) => go({ scale: 'month', date: day })} />}

          {scale === 'month' && (
            <section className="pe-month" aria-label={monthLabel(monthKey)}>
              <div className="pe-panel pe-month-panel">
                <MonthGrid year={year} month={month} index={index} selected={date} max={max} onPick={pickDay} />
                <p className="pe-legend"><span className="t" aria-hidden="true">3</span> 주제 <span className="r" aria-hidden="true">2</span> 복기 · 이 달 기록 {monthTotal}개</p>
              </div>
              {(index.monthOnly.get(monthKey)?.length ?? 0) > 0 && (
                <details className="pe-panel pe-fold">
                  <summary><strong>이 달 복기 (날짜 미상)</strong><span>{index.monthOnly.get(monthKey)?.length}개</span></summary>
                  <RecallList items={index.monthOnly.get(monthKey) ?? []} />
                </details>
              )}
              <DayDetail date={date} index={index} categories={categories} onDay={(day) => go({ date: day })} />
            </section>
          )}

          {scale === 'day' && <DayDetail date={date} index={index} categories={categories} onDay={(day) => go({ date: day })} />}

          {undatedCount > 0 && (
            <details className="pe-panel pe-fold" open={!!needle}>
              <summary><strong>날짜가 없는 기록</strong><span>{undatedCount}개</span></summary>
              {index.undated.topics.length > 0 && <div className="pe-cards">{index.undated.topics.map((topic) => <TopicCard key={topic.id} topic={topic} category={categories.get(topic.categoryId) ?? topic.categoryId} onDay={showDay} />)}</div>}
              {index.undated.recalls.length > 0 && <RecallList items={index.undated.recalls} />}
            </details>
          )}
        </>
      )}
      {view === 'category' && <CategoryView topics={topics} categories={vault.categories} onDay={showDay} />}
      {view === 'recalls' && <RecallsView items={recalls} />}
    </>
  )
}

export default function PastExamsPage() {
  const [vault, setVault] = useState<PastExamVault | null>(rememberedVault)

  return (
    <Screen view="past">
      <div className="pe-page">
        <header className="pe-hero">
          <p className="pe-eyebrow">RECALL ARCHIVE · 시험일 · 분야별 정리</p>
          <h1>기출 모음</h1>
          <p>받은 기출 복기 자료를 달력과 분야별 카드로 봐요. <span className="pe-hero-lock"><span aria-hidden="true">🔒</span> 비밀번호 전용</span></p>
        </header>
        {vault
          ? <VaultView vault={vault} onLock={() => { forgetVault(); setVault(null) }} />
          : <LockScreen onOpen={setVault} />}
      </div>
    </Screen>
  )
}
