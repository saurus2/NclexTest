import { useEffect, useId, useRef, useState } from 'react'
import { Screen } from '../app/study-screen'
import { useArchive } from '../content/archive'
import type { ClientNeed, PracticeQuestion, QuestionDifficulty, QuestionOption } from '../domain/models'
import { clientNeeds, difficulties, difficultyLabels, originLabels, parseClientNeed, parseDifficulty } from '../domain/question-labels'
import '../styles/question-author.css'

interface Draft {
  id: string
  kind: PracticeQuestion['kind']
  lang: PracticeQuestion['lang']
  origin: 'generated' | 'web'
  difficulty: QuestionDifficulty
  clientNeed: ClientNeed
  stem: string
  options: QuestionOption[]
  correct: string[]
  explanation: string
}

type DraftQuestion = Omit<PracticeQuestion, 'topicIds' | 'kind'> & (
  | { kind: 'single_select'; correctOptionId: string }
  | { kind: 'multiple_select'; correctOptionIds: string[] }
)

interface ConceptReference { id: string; title: string }

function checkDraft(draft: Draft) {
  const stem = draft.stem.trim()
  const options = draft.options.map(({ id, text }) => ({ id, text: text.trim() }))
  const explanation = draft.explanation.trim()
  const normalizedOptions = options.map(({ text }) => text.normalize('NFC').toLowerCase().replace(/\s+/g, ' ')).filter(Boolean)
  const correctOptionIds = options.filter(({ id }) => draft.correct.includes(id)).map(({ id }) => id)
  const errors: string[] = []

  if (!stem) errors.push('문제 본문을 입력하세요.')
  if (options.some(({ text }) => !text)) errors.push('모든 선택지의 내용을 입력하세요.')
  if (new Set(normalizedOptions).size < normalizedOptions.length) errors.push('중복 선택지는 서로 다르게 작성하세요.')
  if (draft.kind === 'single_select' && correctOptionIds.length !== 1) errors.push('정답을 하나 표시하세요.')
  if (draft.kind === 'multiple_select' && (correctOptionIds.length < 2 || correctOptionIds.length === options.length)) {
    errors.push('복수 선택형에는 정답이 두 개 이상, 오답이 한 개 이상 있어야 합니다.')
  }
  if (!explanation) errors.push('해설을 입력하세요.')

  const fields = { id: draft.id, revision: 1, lang: draft.lang, origin: draft.origin, difficulty: draft.difficulty, clientNeed: draft.clientNeed, stem, options, explanation }
  const question: DraftQuestion = draft.kind === 'single_select'
    ? { ...fields, kind: draft.kind, correctOptionId: correctOptionIds[0] }
    : { ...fields, kind: draft.kind, correctOptionIds }
  return { errors, question, correctOptionIds }
}

function downloadDraft(question: DraftQuestion, concept: ConceptReference | null) {
  const documentData = { draftSchemaVersion: 1, status: 'needs_review', concept, question }
  const content = new Blob([`${JSON.stringify(documentData, null, 2)}\n`], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(content)
  const link = document.createElement('a')
  link.href = url
  link.download = 'nclex-question-draft.json'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function DraftEditor({ concept }: { concept: ConceptReference | null }) {
  const stemInput = useRef<HTMLTextAreaElement>(null)
  const previewHeading = useRef<HTMLHeadingElement>(null)
  const nextOption = useRef(3)
  const correctGroup = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    id: `draft-${crypto.randomUUID()}`,
    kind: 'single_select',
    lang: 'ko',
    origin: 'generated',
    difficulty: 2,
    clientNeed: 'physiological-adaptation',
    stem: '',
    options: [{ id: 'option-1', text: '' }, { id: 'option-2', text: '' }],
    correct: [],
    explanation: '',
  }))
  const [action, setAction] = useState<'preview' | 'download'>()
  const validation = checkDraft(draft)

  useEffect(() => {
    stemInput.current?.focus()
  }, [])

  useEffect(() => {
    if (action === 'preview') previewHeading.current?.focus()
  }, [action])

  function edit(update: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...update }))
    setAction(undefined)
  }

  function runAction(nextAction: 'preview' | 'download') {
    setAction(nextAction)
    if (nextAction === 'download' && !validation.errors.length) downloadDraft(validation.question, concept)
  }

  return (
    <>
      <form className="author-panel author-editor" onSubmit={(event) => event.preventDefault()}>
        <h2>문항 초안</h2>
        <div className="author-row">
          <label>
            문항 유형
            <select value={draft.kind} onChange={(event) => edit({ kind: event.currentTarget.value === 'multiple_select' ? 'multiple_select' : 'single_select', correct: [] })}>
              <option value="single_select">단일 선택</option>
              <option value="multiple_select">복수 선택</option>
            </select>
          </label>
          <label>
            문항 언어
            <select value={draft.lang} onChange={(event) => edit({ lang: event.currentTarget.value === 'en' ? 'en' : 'ko' })}>
              <option value="ko">한국어</option>
              <option value="en">영어</option>
            </select>
          </label>
        </div>
        <div className="author-row">
          <label>
            문항 출처
            <select value={draft.origin} onChange={(event) => edit({ origin: event.currentTarget.value === 'web' ? 'web' : 'generated' })}>
              <option value="generated">{originLabels.generated}</option>
              <option value="web">{originLabels.web}</option>
            </select>
          </label>
          <label>
            난이도
            <select value={draft.difficulty} onChange={(event) => edit({ difficulty: parseDifficulty(event.currentTarget.value) ?? 2 })}>
              {difficulties.map((level) => <option key={level} value={level}>{difficultyLabels[level]}</option>)}
            </select>
          </label>
        </div>
        <label>
          NCSBN 출제 영역
          <select value={draft.clientNeed} onChange={(event) => edit({ clientNeed: parseClientNeed(event.currentTarget.value) ?? 'physiological-adaptation' })}>
            {clientNeeds.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label>
          문제 본문
          <textarea ref={stemInput} value={draft.stem} onChange={(event) => edit({ stem: event.currentTarget.value })} lang={draft.lang} rows={4} />
        </label>
        <fieldset className="author-options">
          <legend>선택지와 정답</legend>
          <p>{draft.kind === 'single_select' ? '정답을 하나 선택하세요.' : '정답을 두 개 이상 선택하고 오답을 한 개 이상 남기세요.'}</p>
          {draft.options.map(({ id, text }, index) => {
            const label = `선택지 ${index + 1}`
            return (
              <div className="author-option" key={id}>
                <label>
                  {label}
                  <input type="text" value={text} onChange={(event) => edit({ options: draft.options.map((option) => option.id === id ? { ...option, text: event.currentTarget.value } : option) })} lang={draft.lang} />
                </label>
                <label className="author-correct">
                  <input
                    type={draft.kind === 'single_select' ? 'radio' : 'checkbox'}
                    name={correctGroup}
                    aria-label={`${label} 정답`}
                    checked={draft.correct.includes(id)}
                    onChange={(event) => edit({ correct: draft.kind === 'single_select' ? [id] : event.currentTarget.checked ? [...draft.correct, id] : draft.correct.filter((selected) => selected !== id) })}
                  />
                  정답
                </label>
                {draft.options.length > 2 && (
                  <button
                    className="study-header-link"
                    type="button"
                    aria-label={`${label} 삭제`}
                    onClick={() => edit({ options: draft.options.filter((option) => option.id !== id), correct: draft.correct.filter((selected) => selected !== id) })}
                  >
                    삭제
                  </button>
                )}
              </div>
            )
          })}
          <button className="study-button study-button-secondary" type="button" disabled={draft.options.length >= 8} onClick={() => edit({ options: [...draft.options, { id: `option-${nextOption.current++}`, text: '' }] })}>선택지 추가</button>
        </fieldset>
        <label>
          해설
          <textarea value={draft.explanation} onChange={(event) => edit({ explanation: event.currentTarget.value })} lang={draft.lang} rows={3} />
        </label>
        {action && validation.errors.length > 0 && (
          <div className="study-message study-message-error author-errors" role="alert">
            <ul>{validation.errors.map((error) => <li key={error}>{error}</li>)}</ul>
          </div>
        )}
        {action === 'download' && validation.errors.length === 0 && <p role="status">검수용 초안 다운로드를 요청했습니다.</p>}
        <div className="study-actions">
          <button className="study-button study-button-secondary" type="button" onClick={() => runAction('preview')}>미리보기</button>
          <button className="study-button" type="button" onClick={() => runAction('download')}>초안 JSON 다운로드</button>
        </div>
      </form>
      {action === 'preview' && validation.errors.length === 0 && (
        <section className="author-panel author-preview" aria-labelledby="author-preview-title">
          <h2 id="author-preview-title" ref={previewHeading} tabIndex={-1}>문항 미리보기</h2>
          {concept && <p className="author-subtle">개념 참고 · {concept.title}</p>}
          <div lang={draft.lang}>
            <p>{validation.question.stem}</p>
            <ol>
              {validation.question.options.map(({ id, text }) => (
                <li key={id}>{text}{validation.correctOptionIds.includes(id) && <strong lang="ko"> 정답</strong>}</li>
              ))}
            </ol>
            <p>{validation.question.explanation}</p>
          </div>
        </section>
      )}
    </>
  )
}

export default function QuestionAuthorPage() {
  const { archive, loading } = useArchive()
  const [conceptId, setConceptId] = useState('')
  const [started, setStarted] = useState(false)
  const selected = archive?.topics.find(({ id }) => id === conceptId)
  const concept = selected ? { id: selected.id, title: selected.title } : null

  return (
    <Screen view="author">
      <div className="author-page">
        <header className="author-panel author-heading">
          <h1>새 문항 제작</h1>
          <p>문제와 해설을 직접 작성해 검수용 초안을 만드세요. 작성 중인 내용은 페이지를 나가면 사라집니다.</p>
          <label>
            개념 참고
            <select value={conceptId} onChange={(event) => setConceptId(event.currentTarget.value)} disabled={loading}>
              <option value="">{loading ? '개념을 불러오는 중' : '개념 선택 안 함'}</option>
              {archive?.topics.map(({ id, title, englishTitle }) => (
                <option value={id} key={id}>{[title, englishTitle].filter(Boolean).join(' · ')}</option>
              ))}
            </select>
          </label>
          {!started && <button className="study-button" type="button" onClick={() => setStarted(true)}>초안 틀 만들기</button>}
        </header>
        {started && <DraftEditor concept={concept} />}
      </div>
    </Screen>
  )
}
