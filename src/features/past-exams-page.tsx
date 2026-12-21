import { useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { Screen } from '../app/study-screen'
import { fetchEnvelope, forgetVault, openVault, rememberedVault, rememberVault } from '../content/past-exams-vault'
import type { PastExamVault, RecallItem } from '../content/past-exams-vault'
import { groupByExamDate, monthLabel } from '../domain/past-exams'
import '../styles/archive.css'
import '../styles/mock.css'
import '../styles/stats.css'

function dayLabel(date: string | null) {
  if (!date) return '날짜 미확인'
  return new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}

function recallDateLabel(date: string | null) {
  if (!date) return '날짜 미확인'
  if (/^\d{4}-\d{2}$/.test(date)) return `${date.slice(0, 4)}년 ${Number(date.slice(5))}월 (월만 표시된 복기)`
  return dayLabel(date)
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
    <form className="archive-panel past-lock-card" onSubmit={(event) => { void submit(event) }} aria-labelledby="past-lock-heading">
      <h2 id="past-lock-heading"><span aria-hidden="true">🔒</span> 비밀번호로 잠겨 있어요</h2>
      <p>기출 복기 자료는 암호화되어 있고, 비밀번호를 넣으면 이 기기 화면에서만 풀어서 보여 줘요. 비밀번호는 저장하지 않으며 새로고침하거나 잠그면 다시 물어봐요.</p>
      <label htmlFor="past-password">비밀번호</label>
      <div className="past-lock-row">
        <input
          id="past-password" ref={input} type={show ? 'text' : 'password'} autoComplete="current-password"
          value={password} onChange={(event) => setPassword(event.target.value)} aria-invalid={!!error} aria-describedby={error ? 'past-lock-error' : undefined}
          autoCapitalize="none" spellCheck={false}
        />
        <button type="button" className="study-button study-button-secondary" aria-pressed={show} onClick={() => setShow((value) => !value)}>{show ? '숨기기' : '보기'}</button>
      </div>
      {error && <p id="past-lock-error" className="past-lock-error" role="alert">{error}</p>}
      <button className="study-button" type="submit" disabled={busy || !password.trim()}>{busy ? '여는 중…' : '열기'}</button>
      <p className="past-lock-note">NCSBN 응시자 규정상 실제 시험 문항은 공개적으로 공유하면 안 돼요. 비밀번호를 다른 사람에게 알려 주지 마세요.</p>
    </form>
  )
}

function RecallSection({ items }: { items: RecallItem[] }) {
  if (!items.length) return null
  const groups = new Map<string, RecallItem[]>()
  for (const item of items) {
    const key = `${item.date ?? ''}|${item.source}`
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  const ordered = [...groups.entries()].sort(([left], [right]) => right.localeCompare(left))
  return (
    <section className="archive-group" aria-label="복기 글·복기 자료">
      <div className="archive-group-heading"><h2>복기 글·복기 자료</h2><span>{items.length}개 항목</span></div>
      {ordered.map(([key, list], index) => (
        <details key={key} className="archive-panel past-date" open={index === 0}>
          <summary><strong>{recallDateLabel(list[0].date)}</strong><span>{list[0].source} · {list.length}개</span></summary>
          <ul className="past-topics">
            {list.map((item) => (
              <li key={item.id}>
                <div className="past-topic-head">
                  <strong>{item.title}</strong>
                  <span className="past-category">{item.category}</span>
                </div>
                <div className="past-links"><Link to={searchLink(item.title)}>관련 문제 찾기</Link></div>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  )
}

function VaultView({ vault, onLock }: { vault: PastExamVault; onLock: () => void }) {
  const [query, setQuery] = useState('')
  const [view, setView] = useState<'dates' | 'recalls'>('dates')
  const needle = query.trim().toLowerCase()
  const categories = new Map(vault.categories.map(({ id, label }) => [id, label]))
  const topics = useMemo(() => vault.topics.filter((topic) => !needle
    || `${topic.title} ${topic.englishTitle} ${topic.summary}`.toLowerCase().includes(needle)), [vault, needle])
  const recalls = useMemo(() => vault.recalls.filter((item) => !needle
    || `${item.title} ${item.category}`.toLowerCase().includes(needle)), [vault, needle])
  const months = groupByExamDate(topics)
  const datedCount = new Set(vault.topics.flatMap(({ occurrences }) => occurrences.map(({ date }) => date)).filter(Boolean)).size

  return (
    <>
      <div className="archive-panel past-toolbar">
        <p className="archive-source">시험일 {datedCount}개 · 주제 {vault.topics.length}개 · 복기 {vault.recalls.length}개</p>
        <button type="button" className="study-button study-button-secondary" onClick={onLock}><span aria-hidden="true">🔒</span> 잠그기</button>
        <label className="past-search">
          <span className="study-visually-hidden">기출 검색</span>
          <input type="search" placeholder="주제·약물·질환 검색 (예: 디곡신, HELLP)" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <div className="stats-tabs past-view-tabs" role="radiogroup" aria-label="보기 방식">
          {([['dates', `시험일별 주제 (${topics.length})`], ['recalls', `복기 글·자료 (${recalls.length})`]] as const).map(([id, label]) => (
            <label key={id} className={view === id ? 'active' : undefined}>
              <input type="radio" name="past-view" checked={view === id} onChange={() => setView(id)} />{label}
            </label>
          ))}
        </div>
      </div>
      {view === 'recalls' && (recalls.length ? <RecallSection items={recalls} /> : <p className="study-status">검색어에 맞는 복기 항목이 없어요.</p>)}
      {view === 'dates' && !topics.length && <p className="study-status">검색어에 맞는 주제가 없어요.</p>}
      {view === 'dates' && months.map(({ month, dates, topicCount }, monthIndex) => (
        <section key={month ?? 'unknown'} className="archive-group" aria-label={monthLabel(month)}>
          <div className="archive-group-heading"><h2>{monthLabel(month)}</h2><span>{topicCount}개 주제</span></div>
          {dates.map(({ date, topics: list }, dateIndex) => (
            <details key={date ?? 'unknown'} className="archive-panel past-date" open={!!needle || (monthIndex === 0 && dateIndex === 0)}>
              <summary><strong>{dayLabel(date)}</strong><span>{list.length}개 주제</span></summary>
              <ul className="past-topics">
                {list.map((topic) => (
                  <li key={topic.id}>
                    <div className="past-topic-head">
                      <strong>{topic.title}</strong>
                      {topic.englishTitle && <span lang="en">{topic.englishTitle}</span>}
                      <span className="past-category">{categories.get(topic.categoryId) ?? topic.categoryId}</span>
                    </div>
                    {topic.summary && <p>{topic.summary}</p>}
                    <div className="past-links"><Link to={searchLink(topic.englishTitle || topic.title)}>관련 문제 찾기</Link></div>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </section>
      ))}
    </>
  )
}

export default function PastExamsPage() {
  const [vault, setVault] = useState<PastExamVault | null>(rememberedVault)

  return (
    <Screen view="past">
      <div className="archive-library past-page">
        <header className="archive-panel archive-hero">
          <h1>기출 모음</h1>
          <p className="archive-source"><span className="past-lock" aria-hidden="true">🔒</span> 비밀번호 전용 · 받은 기출 복기 자료를 시험일별로 모아 봐요.</p>
        </header>
        {vault
          ? <VaultView vault={vault} onLock={() => { forgetVault(); setVault(null) }} />
          : <LockScreen onOpen={setVault} />}
      </div>
    </Screen>
  )
}
