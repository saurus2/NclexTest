import { useId, useState } from 'react'
import { Screen } from '../app/study-screen'
import { findResolution, readOpenRequests, requestMessage, resolvedRequests, writeOpenRequests } from '../content/requests'
import type { OpenRequest } from '../content/requests'
import '../styles/archive.css'
import '../styles/requests.css'

function loadOpen() {
  try {
    return readOpenRequests()
  } catch {
    return []
  }
}

export default function RequestsPage() {
  const inputId = useId()
  const [draft, setDraft] = useState('')
  const [open, setOpen] = useState<OpenRequest[]>(loadOpen)
  const [status, setStatus] = useState<string>()
  const pending = open.filter(({ text }) => !findResolution(text))

  function save(next: OpenRequest[]) {
    setOpen(next)
    try {
      writeOpenRequests(next)
    } catch {
      setStatus('이 브라우저에 요청을 저장하지 못했어요. 새로고침하면 사라질 수 있어요.')
    }
  }

  function add() {
    const text = draft.replace(/^[\s☐]+/u, '').trim()
    if (!text) return
    save([...open, { id: `${Date.now()}`, text, createdAt: new Date().toISOString() }])
    setDraft('')
    setStatus(findResolution(text) ? '이미 처리된 요청이에요. 아래에서 답변을 확인하세요.' : '요청을 남겼어요.')
  }

  async function copy() {
    const message = requestMessage(pending)
    try {
      await navigator.clipboard.writeText(message)
      setStatus('요청 문구를 복사했어요. Claude에게 그대로 보내세요.')
    } catch {
      setStatus(`복사하지 못했어요. 아래 문구를 직접 복사하세요.\n${message}`)
    }
  }

  return (
    <Screen view="requests">
      <div className="archive-library requests-page">
        <header className="archive-panel archive-hero">
          <h1>요청</h1>
          <p className="archive-source">원하는 기능이나 고칠 점을 남기세요. 열린 요청은 <span className="request-mark open" aria-hidden="true">☐</span>, 처리된 요청은 <span className="request-mark done" aria-hidden="true">✅</span>로 표시됩니다.</p>
        </header>

        <section className="archive-panel requests-form" aria-labelledby="requests-new">
          <h2 id="requests-new">새 요청</h2>
          <form onSubmit={(event) => { event.preventDefault(); add() }}>
            <label htmlFor={inputId}>요청 내용</label>
            <textarea id={inputId} rows={2} value={draft} placeholder="예: 영어로 문제풀게 해주세요" onChange={(event) => setDraft(event.currentTarget.value)} />
            <div className="requests-actions">
              <button className="study-button" type="submit" disabled={!draft.trim()}>요청 남기기</button>
              <button className="study-button study-button-secondary" type="button" disabled={!pending.length} onClick={() => { void copy() }}>요청 문구 복사</button>
            </div>
          </form>
          <p className="requests-help">요청은 이 브라우저에만 저장됩니다. ‘요청 문구 복사’로 <code>☐ 요청 내용</code> 줄을 복사해 Claude에게 보내면, 처리한 뒤 <code>✅ 요청 내용</code>으로 답하고 아래 처리 완료 목록에 올립니다.</p>
          {status && <p className="requests-status" role="status">{status}</p>}
        </section>

        <section className="archive-group" aria-labelledby="requests-open">
          <div className="archive-group-heading"><h2 id="requests-open">열린 요청</h2><span>{pending.length}건</span></div>
          {pending.length ? (
            <ul className="requests-list" aria-label="열린 요청">
              {pending.map((request) => (
                <li key={request.id} className="archive-panel request-item">
                  <p><span className="request-mark open" aria-label="열린 요청">☐</span> {request.text}</p>
                  <button type="button" className="study-button study-button-secondary" aria-label={`${request.text} 요청 삭제`} onClick={() => save(open.filter(({ id }) => id !== request.id))}>삭제</button>
                </li>
              ))}
            </ul>
          ) : <p className="archive-source">열린 요청이 없습니다.</p>}
        </section>

        <section className="archive-group" aria-labelledby="requests-done">
          <div className="archive-group-heading"><h2 id="requests-done">처리 완료</h2><span>{resolvedRequests.length}건</span></div>
          <ul className="requests-list" aria-label="처리된 요청">
            {resolvedRequests.map((request) => (
              <li key={request.id} className="archive-panel request-item done">
                <p className="request-title"><span className="request-mark done" aria-label="처리됨">✅</span> {request.request}</p>
                <p className="request-reply">{request.reply}</p>
                <p className="archive-source">처리일 {request.resolvedAt}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Screen>
  )
}
