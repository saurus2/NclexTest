import { Link } from 'react-router'
import { Screen } from '../app/study-screen'
import { useArchive } from '../content/archive'
import type { Archive } from '../content/archive'
import '../styles/archive.css'

function dateGroups({ topics }: Archive) {
  const groups = new Map<string, { count: number; topics: Set<string> }>()
  for (const topic of topics) {
    for (const { date } of topic.occurrences) {
      const key = date ?? 'unknown'
      const group = groups.get(key) ?? { count: 0, topics: new Set<string>() }
      group.count++
      group.topics.add(topic.id)
      groups.set(key, group)
    }
  }
  return [...groups].sort(([left], [right]) => {
    if (left === 'unknown') return 1
    if (right === 'unknown') return -1
    return right.localeCompare(left)
  })
}

export default function SourcesPage() {
  const { archive, isLocal, loading, error } = useArchive()

  return (
    <Screen view="sources">
      <div className="archive-library">
        <header className="archive-panel archive-hero">
          <h1>자료 현황</h1>
          <p className="archive-source">학습 자료와 자료에 기록된 날짜를 찾아보세요.</p>
          {error && <p role="status">{error}</p>}
        </header>
        <section className="archive-group" aria-labelledby="sources-inventory">
          <div className="archive-group-heading"><h2 id="sources-inventory">자료 목록</h2></div>
          <ul className="archive-card-list" role="list">
            <li className="archive-panel archive-card">
              <h3>{archive?.source.title ?? 'HTML 개념 아카이브'}</h3>
              <p className="archive-card-summary">
                {archive
                  ? `${isLocal ? '로컬 원본' : '공개 개념 요약'} · ${archive.categories.length}개 분야 · ${archive.topics.length}개 학습 주제`
                  : loading ? '개념 자료를 불러오는 중이에요.' : '표시할 개념 자료가 없어요.'}
              </p>
              <Link className="archive-back" to="/archive">개념 정리 보기</Link>
            </li>
            <li className="archive-panel archive-card">
              <h3>시험 직전 정리</h3>
              <p className="archive-card-summary">시험 직전 핵심 개념을 묶음별로 읽어요.</p>
              <Link className="archive-back" to="/pdf">PDF 학습 보기</Link>
            </li>
          </ul>
        </section>
        {archive && (
          <section className="archive-group" aria-labelledby="sources-dates">
            <div className="archive-group-heading"><h2 id="sources-dates">자료에 기록된 날짜</h2></div>
            {!archive.topics.some(({ occurrences }) => occurrences.length) && (
              <p className="archive-card-summary">공개 개념에는 확인된 시험일이 없습니다. <Link to="/archive?date=unknown">날짜 미확인</Link></p>
            )}
            <ul className="archive-card-list" role="list">
              {dateGroups(archive).map(([key, group]) => (
                <li className="archive-panel archive-card archive-card-compact" key={key}>
                  <h3><Link to={`/archive?date=${key}`}>{key === 'unknown' ? '날짜 미확인' : key}</Link></h3>
                  <p className="archive-source">개념 {group.topics.size}개 · 기록 {group.count}건</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Screen>
  )
}
