import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Screen } from '../app/study-screen'
import { publicArchive, useArchive } from '../content/archive'
import type { Archive } from '../content/archive'
import { loadPublishedBank } from '../content/bank'
import { localMasterUrl } from '../content/master-source'
import '../styles/archive.css'
import '../styles/sources.css'

const publishedQuestionCount = loadPublishedBank().questions.length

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
  const isDevelopment = import.meta.env.DEV
  const [masterAvailable, setMasterAvailable] = useState(false)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const controller = new AbortController()
    void fetch(localMasterUrl, { method: 'HEAD', cache: 'no-store', signal: controller.signal })
      .then((response) => {
        if (!controller.signal.aborted) {
          setMasterAvailable(response.ok && Boolean(response.headers.get('content-type')?.includes('application/json')))
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])

  const archiveAccess = isLocal ? '현재 환경에서 개념 카드 열람 가능'
    : loading ? '로컬 개념 자료 확인 중'
    : isDevelopment ? '로컬 추출본을 준비하면 열람 가능'
    : '로컬 개발 환경에서 열람'
  const sources = [
    {
      title: '디온 아카이브 · HTML',
      extent: '8개 분야 · 개념 카드 276개 · 날짜·출현 배지 368개',
      coverage: '로컬 개념 정리에 한·영 제목, 노트, 출현 기록을 연결했습니다.',
      access: archiveAccess,
      link: { to: '/archive', text: '개념 정리 보기' },
    },
    {
      title: 'NCLEX RN Master 문제은행 · HTML',
      extent: '문항 218개 · 10개 분야 · 10가지 형식',
      coverage: '분야와 형식별로 검색할 수 있는 로컬 읽기 자료입니다. 공개 연습 문항은 별도로 작성했습니다.',
      access: masterAvailable ? '현재 환경에서 문항 열람 가능' : '로컬 원본 파일 준비 시 열람',
      link: isDevelopment && masterAvailable ? { to: '/master-source', text: '문항 자료 찾기' } : undefined,
    },
    {
      title: '시험 직전 정리 · PDF',
      extent: '10쪽 · 전체 페이지 텍스트 추출',
      coverage: '로컬 PDF 학습에서 페이지별 추출 텍스트와 원본을 열 수 있습니다.',
      access: isDevelopment ? '로컬 파일 준비 시 열람 · 공개 요약도 제공' : '공개 근거 기반 학습 요약 열람',
      link: { to: '/pdf', text: 'PDF 학습 보기' },
    },
    {
      title: 'NCLEX 전범위 · PDF',
      extent: '1,337쪽 · 약 132 MiB',
      coverage: '원본 페이지를 찾아 읽는 자료입니다. 페이지 텍스트는 학습 데이터로 연결되지 않았습니다.',
      access: isDevelopment ? '로컬 원본 파일 준비 시 열람' : '로컬 개발 환경에서 열람',
      link: isDevelopment ? { to: '/pdf', text: '전범위 PDF 열람 확인' } : undefined,
    },
    {
      title: '첨부 화면 예시 · 이미지',
      extent: '화면 2장',
      coverage: '검색 결과에서 개념을 펼치고 관련 문항으로 이어지는 탐색 흐름에 참고했습니다.',
      access: '화면 설계 참고용 · 이미지의 출제 횟수와 랭킹은 연결되지 않음',
    },
  ]

  return (
    <Screen view="sources">
      <div className="archive-library">
        <header className="archive-panel archive-hero">
          <h1>자료 현황</h1>
          <p className="archive-source">공개 학습 자료와 로컬 참고 자료의 반영 범위를 확인하세요.</p>
          {error && <p role="status">{error}</p>}
        </header>
        <section className="archive-group" aria-labelledby="sources-published">
          <div className="archive-group-heading"><h2 id="sources-published">공개 학습 자료</h2></div>
          <div className="archive-panel archive-card source-public">
            <p className="archive-card-summary">
              {publicArchive.categories.length}개 분야 · 공개 개념 {publicArchive.topics.length}개 · 창작 연습 문항 {publishedQuestionCount}개
            </p>
            <p className="archive-source">공개 빌드에는 별도로 작성한 개념 요약과 연습 문항을 담았습니다. 원본 파일, 제3자 문항, 추출본은 포함하지 않습니다.</p>
            <div className="source-actions">
              <Link className="archive-back" to="/archive?scope=public">공개 개념 보기</Link>
              <Link className="archive-back" to="/">공개 연습 문제 보기</Link>
            </div>
          </div>
        </section>
        <section className="archive-group" aria-labelledby="sources-inventory">
          <div className="archive-group-heading"><h2 id="sources-inventory">자료 목록</h2></div>
          <ul className="archive-card-list" role="list">
            {sources.map(({ title, extent, coverage, access, link }) => (
              <li key={title} className="archive-panel archive-card">
                <h3>{title}</h3>
                <dl className="source-details">
                  <div><dt>원본 범위</dt><dd>{extent}</dd></div>
                  <div><dt>앱 반영</dt><dd>{coverage}</dd></div>
                  <div><dt>현재 접근</dt><dd>{access}</dd></div>
                </dl>
                {link && <Link className="archive-back" to={link.to}>{link.text}</Link>}
              </li>
            ))}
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
