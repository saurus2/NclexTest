import { useId, useState } from 'react'
import { maxNoteLength, setNote, useNotes } from '../storage/notes'

/** A small "오답 노트" editor for one question: why I got it wrong, the rule to remember. */
export function NoteEditor({ questionId, defaultOpen = false, label = '오답 노트' }: { questionId: string; defaultOpen?: boolean; label?: string }) {
  const notes = useNotes()
  const saved = notes[questionId]?.text ?? ''
  const [draft, setDraft] = useState<string>()
  const [status, setStatus] = useState<string>()
  const id = useId()
  const text = draft ?? saved
  const dirty = draft !== undefined && draft.trim() !== saved

  function save(value = text) {
    try {
      setNote(questionId, value)
      setDraft(undefined)
      setStatus(value.trim() ? '저장했어요.' : '메모를 지웠어요.')
    } catch {
      setStatus('이 브라우저에서 저장하지 못했어요.')
    }
  }

  return (
    <details className="note-editor" open={defaultOpen || !!saved || undefined}>
      <summary><span aria-hidden="true">📝</span> {label}{saved ? ' · 저장됨' : ''}</summary>
      <label htmlFor={id} className="study-visually-hidden">{label} 내용</label>
      <textarea
        id={id}
        value={text}
        maxLength={maxNoteLength}
        rows={3}
        placeholder="왜 틀렸는지, 다음에 기억할 규칙을 적어 두세요. 예: 칼륨 보충 전 소변량 30 mL/h 확인"
        onChange={(event) => { setDraft(event.target.value); setStatus(undefined) }}
        onBlur={() => { if (dirty) save() }}
      />
      <div className="note-editor-actions">
        <button type="button" className="study-button study-button-secondary" disabled={!dirty} onClick={() => save()}>저장</button>
        {saved && <button type="button" className="review-reset" onClick={() => save('')}>메모 지우기</button>}
        <span role="status" className="note-editor-status">{status}</span>
      </div>
    </details>
  )
}
