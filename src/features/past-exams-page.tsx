import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Screen } from '../app/study-screen'
import { useArchive } from '../content/archive'
import { groupByExamDate, monthLabel } from '../domain/past-exams'
import '../styles/archive.css'
import '../styles/mock.css'

function dayLabel(date: string | null) {
  if (!date) return '날짜 미확인'
  return new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}

interface RecallItem { id: string; source: string; date: string | null; place: string | null; title: string; category: string }

/** Recall posts and recall PDFs, built locally by scripts/build_local_recalls.py; only the loopback dev server serves them. */
function useLocalRecalls(enabled: boolean) {
  const [items, setItems] = useState<RecallItem[]>([])
  useEffect(() => {
    if (!import.meta.env.DEV || !enabled) return
    let live = true
    fetch(import.meta.env.DEV ? '/__nclex_local_recalls.json' : '', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() as Promise<{ items: RecallItem[] }> : { items: [] })
      .then((data) => { if (live) setItems(Array.isArray(data.items) ? data.items : []) }, () => undefined)
    return () => { live = false }
  }, [enabled])
  return items
}

function recallDateLabel(date: string | null) {
  if (!date) return '날짜 미확인'
  if (/^\d{4}-\d{2}$/.test(date)) return `${Number(date.slice(5))}월 (날짜 없이 월만 표시된 복기)`
  return dayLabel(date)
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
                <div className="past-links">
                  <Link to={`/?q=${encodeURIComponent(item.title.replace(/^Q\d+\s*/, '').slice(0, 30))}`}>관련 문제 찾기</Link>
                </div>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  )
}

function PublicNotice() {
  return (
    <section className="archive-panel past-notice" aria-labelledby="past-notice-heading">
      <h2 id="past-notice-heading">로컬 전용 화면이에요</h2>
      <p>NCSBN 응시자 규정상 실제 시험 문항과 시험일은 공유할 수 없어, 기출 모음은 받은 파일이 있는 이 기기의 로컬 개발 화면에서만 열려요. 공개 사이트에는 기출 내용이나 날짜를 넣지 않았어요.</p>
      <div className="past-links">
        <Link className="archive-back" to="/">공개 문제 풀기</Link>
        <Link className="archive-back" to="/mock">모의고사</Link>
      </div>
    </section>
  )
}

export default function PastExamsPage() {
  const { archive, isLocal, loading, error } = useArchive()
  const recalls = useLocalRecalls(isLocal)
  const months = archive && isLocal ? groupByExamDate(archive.topics) : []
  const categories = new Map(archive?.categories.map(({ id, label }) => [id, label]))
  const datedCount = months.flatMap(({ dates }) => dates).filter(({ date }) => date).length

  return (
    <Screen view="past">
      <div className="archive-library past-page">
        <header className="archive-panel archive-hero">
          <h1>기출 모음</h1>
          <p className="archive-source"><span className="past-lock" aria-hidden="true">🔒</span> 로컬 전용 · 받은 기출 복기 자료를 시험일별로 모아 봐요.</p>
        </header>
        {loading && <p className="study-status" role="status">로컬 기출 자료를 불러오는 중이에요.</p>}
        {!loading && !isLocal && <PublicNotice />}
        {error && <p className="study-status" role="alert">{error}</p>}
        {isLocal && (
          <>
            <p className="archive-source past-summary">시험일 {datedCount}개 · 주제 {archive?.topics.length ?? 0}개. 내용은 이 기기에서만 보이고 공개 빌드에는 들어가지 않아요.</p>
            <RecallSection items={recalls} />
            {months.map(({ month, dates, topicCount }) => (
              <section key={month ?? 'unknown'} className="archive-group" aria-label={monthLabel(month)}>
                <div className="archive-group-heading"><h2>{monthLabel(month)}</h2><span>{topicCount}개 주제</span></div>
                {dates.map(({ date, topics }) => (
                  <details key={date ?? 'unknown'} className="archive-panel past-date" open={date === months[0]?.dates[0]?.date}>
                    <summary><strong>{dayLabel(date)}</strong><span>{topics.length}개 주제</span></summary>
                    <ul className="past-topics">
                      {topics.map((topic) => (
                        <li key={topic.id}>
                          <div className="past-topic-head">
                            <strong>{topic.title}</strong>
                            {topic.englishTitle && <span lang="en">{topic.englishTitle}</span>}
                            <span className="past-category">{categories.get(topic.categoryId) ?? topic.categoryId}</span>
                          </div>
                          {topic.summary && <p>{topic.summary}</p>}
                          <div className="past-links">
                            <Link to={`/archive?topic=${encodeURIComponent(topic.id)}`}>개념 보기</Link>
                            <Link to={`/?q=${encodeURIComponent(topic.englishTitle || topic.title)}`}>관련 문제</Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </section>
            ))}
          </>
        )}
      </div>
    </Screen>
  )
}
