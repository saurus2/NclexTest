import { useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router'
import { Screen } from '../app/study-screen'
import { publicArchive } from '../content/archive'
import { publishedReviewGroups } from '../content/published-concepts'
import '../styles/study-map.css'

const categoryCounts = new Map<string, number>()
for (const { categoryId } of publicArchive.topics) {
  categoryCounts.set(categoryId, (categoryCounts.get(categoryId) ?? 0) + 1)
}
const maxCategoryCount = Math.max(1, ...categoryCounts.values())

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
          <p>공개 개념 {publicArchive.topics.length}개를 주제 묶음이나 분야로 찾아보세요.</p>
        </header>

        <section className="study-map-section" aria-labelledby="study-map-review-heading">
          <h2 id="study-map-review-heading">공개 개념으로 복습하기</h2>
          <ul className="study-map-groups" role="list">
            {publishedReviewGroups.map(({ title, topicIds }, index) => (
              <li key={title}>
                <Link
                  className="study-map-group"
                  to={`/pdf?page=${index + 1}&scope=public`}
                  aria-labelledby={`study-map-group-title-${index}`}
                  aria-describedby={`study-map-group-count-${index}`}
                >
                  <span>
                    <strong id={`study-map-group-title-${index}`}>{title}</strong>
                    <span id={`study-map-group-count-${index}`}>{topicIds.length}개 개념</span>
                  </span>
                  <span className="study-map-arrow" aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="study-map-section" aria-labelledby="study-map-category-heading">
          <h2 id="study-map-category-heading">분야별 공개 개념</h2>
          <ul className="study-map-categories" role="list">
            {publicArchive.categories.map(({ id, label }) => {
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
