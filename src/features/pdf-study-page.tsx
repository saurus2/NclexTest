import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { z } from 'zod'
import { Notice, Screen } from '../app/study-screen'
import { publishedConcepts, publishedReviewGroups } from '../content/published-concepts'
import '../styles/pdf-study.css'

const documentSchema = z.object({
  title: z.string().trim().min(1),
  pages: z.array(z.object({ number: z.int().positive(), text: z.string() })).min(1),
}).refine(({ pages }) => pages.every(({ number }, index) => number === index + 1))

type StudyDocument = z.infer<typeof documentSchema>

const publicDocument: StudyDocument = {
  title: '시험 직전 핵심 개념',
  pages: publishedReviewGroups.map((_, index) => ({ number: index + 1, text: '' })),
}
const conceptsById = new Map(publishedConcepts.map((concept) => [concept.id, concept]))

type DocumentState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; document: StudyDocument; local: boolean; missing?: boolean }

const publicState: Extract<DocumentState, { status: 'ready' }> = { status: 'ready', document: publicDocument, local: false }

function FullStudyPdfLink() {
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    void fetch('/__nclex_full_study.pdf', {
      method: 'HEAD', cache: 'no-store', signal: controller.signal,
    }).then((response) => {
      if (!controller.signal.aborted) {
        setAvailable(response.ok && response.headers.get('content-type') === 'application/pdf')
      }
    }).catch(() => {})
    return () => controller.abort()
  }, [])

  return available ? (
    <a className="pdf-study-original" href="/__nclex_full_study.pdf" target="_blank" rel="noreferrer">
      전범위 PDF 원본 열기
    </a>
  ) : null
}

function PdfReader({
  document,
  local,
  missing,
  allowLocalSource,
}: {
  document: StudyDocument; local: boolean; missing?: boolean
  allowLocalSource: boolean
}) {
  const [params, setParams] = useSearchParams()
  const requestedPage = params.get('page')
  const pageIndex = requestedPage && /^[1-9]\d*$/.test(requestedPage)
    ? document.pages.findIndex(({ number }) => number === Number(requestedPage))
    : 0
  const index = Math.max(0, pageIndex)
  const page = document.pages[index]
  const group = local ? undefined : publishedReviewGroups[index]
  const heading = useRef<HTMLHeadingElement>(null)
  const previousPage = useRef(page.number)
  const paragraphs = page.text.trim().split(/\n\s*\n/).filter(Boolean)

  useLayoutEffect(() => {
    if (previousPage.current !== page.number) {
      heading.current?.focus({ preventScroll: true })
      heading.current?.scrollIntoView({ block: 'start' })
      previousPage.current = page.number
    }
  }, [page.number])

  function pageParams(number: number) {
    const next = new URLSearchParams(params)
    next.set('page', String(number))
    return next
  }

  return (
    <div className="pdf-study">
      <header className="pdf-study-panel pdf-study-header">
        <h1>시험 직전 정리</h1>
        <p className="pdf-study-source">{document.title}</p>
        <p className="pdf-study-meta">
          {local ? 'PDF 페이지에서 추출한 텍스트입니다. 표, 강조, 읽기 순서는 원본에서 확인할 수 있어요.' : '공개 보건·간호 자료를 근거로 정리한 학습 요약입니다.'}
        </p>
        {missing && <p role="status" className="pdf-study-meta">로컬 PDF 텍스트가 준비되면 여기에 표시됩니다.</p>}
        {import.meta.env.DEV && allowLocalSource && <FullStudyPdfLink />}
        <label className="pdf-study-select">
          {local ? '페이지 이동' : '주제 이동'}
          <select value={page.number} onChange={(event) => setParams(pageParams(Number(event.currentTarget.value)))}>
            {document.pages.map(({ number }, position) => (
              <option key={number} value={number}>{local ? `${number}쪽` : publishedReviewGroups[position].title}</option>
            ))}
          </select>
        </label>
      </header>

      <article className="pdf-study-panel pdf-study-page" aria-labelledby="pdf-page-heading">
        <div className="pdf-study-page-header">
          <h2 id="pdf-page-heading" ref={heading} tabIndex={-1}>{group?.title ?? `${page.number}쪽`}</h2>
          <span className="pdf-study-meta">전체 {document.pages.length}{local ? '쪽' : '개 주제 묶음'}</span>
        </div>
        {group ? (
          <ul className="pdf-study-concepts">
            {group.topicIds.map((id) => {
              const concept = conceptsById.get(id)
              if (!concept) return null
              return <li key={id}>
                <Link to={`/archive?scope=public&topic=${id}`}>{concept.title}</Link>
                <p>{concept.summary}</p>
              </li>
            })}
          </ul>
        ) : paragraphs.length > 0 ? (
          <div className="pdf-study-prose">
            {paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}
          </div>
        ) : (
          <p role="status">이 페이지에서 읽을 수 있는 텍스트를 찾지 못했어요.</p>
        )}
        <nav className="pdf-study-actions" aria-label="PDF 페이지 이동">
          {index > 0 && (
            <Link className="study-button study-button-secondary" to={{ search: pageParams(document.pages[index - 1].number).toString() }}>
              {local ? '이전 쪽' : '이전 주제'}
            </Link>
          )}
          {index + 1 < document.pages.length && (
            <Link className="study-button study-button-secondary" to={{ search: pageParams(document.pages[index + 1].number).toString() }}>
              {local ? '다음 쪽' : '다음 주제'}
            </Link>
          )}
          {import.meta.env.DEV && local && (
            <a className="pdf-study-original" href={`/__nclex_pdf_study.pdf#page=${page.number}`} target="_blank" rel="noreferrer">
              PDF 원본 {page.number}쪽 열기
            </a>
          )}
        </nav>
      </article>
    </div>
  )
}

export default function PdfStudyPage() {
  const [params] = useSearchParams()
  const preferPublic = params.get('scope') === 'public'
  const [loaded, setState] = useState<DocumentState>(import.meta.env.DEV ? { status: 'loading' } : publicState)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!import.meta.env.DEV || preferPublic) return
    const controller = new AbortController()
    async function load() {
      const response = await fetch('/__nclex_pdf_study.json', { cache: 'no-store', signal: controller.signal })
      if (response.status === 404 || (response.ok && !response.headers.get('content-type')?.includes('application/json'))) {
        if (!controller.signal.aborted) setState({ ...publicState, missing: true })
        return
      }
      if (!response.ok) throw new Error('PDF data unavailable')
      const document = documentSchema.parse(await response.json())
      if (!controller.signal.aborted) setState({ status: 'ready', document, local: true })
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setState({ status: 'error' })
    })
    return () => controller.abort()
  }, [reload, preferPublic])

  const state = preferPublic ? publicState : loaded

  return (
    <Screen view="pdf">
      {state.status === 'ready' && <PdfReader document={state.document} local={state.local} missing={state.missing} allowLocalSource={!preferPublic} />}
      {state.status === 'loading' && <Notice>PDF 학습 자료를 불러오는 중입니다.</Notice>}
      {state.status === 'error' && (
        <Notice onRetry={() => {
          setState({ status: 'loading' })
          setReload((count) => count + 1)
        }}>PDF 학습 자료를 읽지 못했어요.</Notice>
      )}
    </Screen>
  )
}
