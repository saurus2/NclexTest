import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { z } from 'zod'
import { Notice, Screen } from '../app/study-screen'
import '../styles/pdf-study.css'

const documentSchema = z.object({
  title: z.string().trim().min(1),
  pages: z.array(z.object({ number: z.int().positive(), text: z.string() })).min(1),
}).refine(({ pages }) => pages.every(({ number }, index) => number === index + 1))

type StudyDocument = z.infer<typeof documentSchema>

const demoDocument: StudyDocument = {
  title: '합성 PDF 학습 예시',
  pages: [
    { number: 1, text: '시험 직전 학습 자료의 화면 예시입니다.\n\n읽으면서 확인할 개념과 이어서 볼 자료를 짧게 정리하세요.' },
    { number: 2, text: '다른 쪽으로 이동하는 예시입니다.\n\n페이지 이동 메뉴에서 필요한 쪽으로 돌아올 수 있어요.' },
  ],
}

type DocumentState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; document: StudyDocument; local: boolean; missing?: boolean }

const demoState = { status: 'ready', document: demoDocument, local: false } satisfies DocumentState

function PdfReader({
  document,
  local,
  missing,
}: {
  document: StudyDocument; local: boolean; missing?: boolean
}) {
  const [params, setParams] = useSearchParams()
  const requestedPage = params.get('page')
  const pageIndex = requestedPage && /^[1-9]\d*$/.test(requestedPage)
    ? document.pages.findIndex(({ number }) => number === Number(requestedPage))
    : 0
  const index = Math.max(0, pageIndex)
  const page = document.pages[index]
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
          {local ? 'PDF 페이지에서 추출한 텍스트입니다. 표, 강조, 읽기 순서는 원본에서 확인할 수 있어요.' : '연습용 화면 예시'}
        </p>
        {missing && <p role="status" className="pdf-study-meta">로컬 PDF 텍스트가 준비되면 여기에 표시됩니다.</p>}
        <label className="pdf-study-select">
          페이지 이동
          <select value={page.number} onChange={(event) => setParams(pageParams(Number(event.currentTarget.value)))}>
            {document.pages.map(({ number }) => <option key={number} value={number}>{number}쪽</option>)}
          </select>
        </label>
      </header>

      <article className="pdf-study-panel pdf-study-page" aria-labelledby="pdf-page-heading">
        <div className="pdf-study-page-header">
          <h2 id="pdf-page-heading" ref={heading} tabIndex={-1}>{page.number}쪽</h2>
          <span className="pdf-study-meta">전체 {document.pages.length}쪽</span>
        </div>
        {paragraphs.length > 0 ? (
          <div className="pdf-study-prose">
            {paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}
          </div>
        ) : (
          <p role="status">이 페이지에서 읽을 수 있는 텍스트를 찾지 못했어요.</p>
        )}
        <nav className="pdf-study-actions" aria-label="PDF 페이지 이동">
          {index > 0 && (
            <Link className="study-button study-button-secondary" to={{ search: pageParams(document.pages[index - 1].number).toString() }}>
              이전 쪽
            </Link>
          )}
          {index + 1 < document.pages.length && (
            <Link className="study-button study-button-secondary" to={{ search: pageParams(document.pages[index + 1].number).toString() }}>
              다음 쪽
            </Link>
          )}
          {local && (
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
  const [state, setState] = useState<DocumentState>(import.meta.env.DEV ? { status: 'loading' } : demoState)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const controller = new AbortController()
    async function load() {
      const response = await fetch('/__nclex_pdf_study.json', { cache: 'no-store', signal: controller.signal })
      if (response.status === 404 || (response.ok && !response.headers.get('content-type')?.includes('application/json'))) {
        if (!controller.signal.aborted) setState({ ...demoState, missing: true })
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
  }, [reload])

  return (
    <Screen view="pdf">
      {state.status === 'ready' && <PdfReader document={state.document} local={state.local} missing={state.missing} />}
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
