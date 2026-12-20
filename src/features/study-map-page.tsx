import { useLayoutEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Screen } from '../app/study-screen'
import { loadPublishedBank } from '../content/bank'
import { publishedCategories, publishedConcepts, publishedReviewGroups } from '../content/published-concepts'
import '../styles/study-map.css'

const categoryCounts = new Map<string, number>()
for (const { categoryId } of publishedConcepts) {
  categoryCounts.set(categoryId, (categoryCounts.get(categoryId) ?? 0) + 1)
}
const maxCategoryCount = Math.max(1, ...categoryCounts.values())
const questionCounts = new Map<string, number>()
for (const { topicIds } of loadPublishedBank().questions) {
  for (const id of topicIds) questionCounts.set(id, (questionCounts.get(id) ?? 0) + 1)
}
const categoryLabels = new Map(publishedCategories.map(({ id, label }) => [id, label]))
const normalize = (value: string) => value.normalize('NFC').toLowerCase()
const conceptIndex = publishedConcepts.map((concept) => ({
  concept,
  text: normalize([concept.title, concept.englishTitle, concept.tag, concept.summary, ...concept.notes].join(' ')),
}))

function ConceptBrowser() {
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
    <section className="study-map-section" aria-labelledby="study-map-concepts-heading">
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
      {matches.length === 0 ? <p className="study-empty">조건에 맞는 개념이 없습니다.</p> : (
        <ul className="study-map-concepts" role="list">
          {matches.map(({ concept }) => {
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
    </section>
  )
}

export default function StudyMapPage() {
  const heading = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [])

  return (
    <Screen view="map">
      <div className="study-map">
        <header className="study-map-intro">
          <h1 tabIndex={-1} ref={heading}>학습 지도</h1>
          <p>공개 개념 {publishedConcepts.length}개를 주제 묶음이나 분야로 찾아보세요.</p>
        </header>

        <section className="study-map-section" aria-labelledby="study-map-review-heading">
          <h2 id="study-map-review-heading">공개 개념으로 복습하기</h2>
          <ul className="study-map-groups" role="list">
            {publishedReviewGroups.map(({ title, topicIds }, index) => (
              <li key={title}>
                <Link
                  className="study-map-group"
                  to={`/practice?n=20&topic=${topicIds.map(encodeURIComponent).join(',')}`}
                  aria-labelledby={`study-map-group-title-${index}`}
                  aria-describedby={`study-map-group-count-${index}`}
                >
                  <span>
                    <strong id={`study-map-group-title-${index}`}>{title}</strong>
                    <span id={`study-map-group-count-${index}`}>{topicIds.length}개 개념 · 바로 풀기</span>
                  </span>
                  <span className="study-map-arrow" aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <ConceptBrowser />

        <section className="study-map-section" aria-labelledby="study-map-category-heading">
          <h2 id="study-map-category-heading">분야별 공개 개념</h2>
          <ul className="study-map-categories" role="list">
            {publishedCategories.map(({ id, label }) => {
              const count = categoryCounts.get(id) ?? 0
              return (
                <li key={id}>
                  <Link className="study-map-category" to={`/archive?scope=public&category=${id}`}>
                    <strong>{label}</strong>
                    <span className="study-map-track" aria-hidden="true">
                      <span style={{ width: `${100 * count / maxCategoryCount}%` }} />
                    </span>
                    <span className="study-map-count">{count}개</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </Screen>
  )
}
