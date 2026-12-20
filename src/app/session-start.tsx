import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { MockSettings, PracticeQuestion, StudySession } from '../domain/models'
import { createStudySession, maxSessionQuestions } from '../domain/study'
import { StorageError, studyRepository } from '../storage/studyRepository'
import { errorMessage } from './study-screen'

interface Confirmation {
  active: StudySession
  questions: readonly PracticeQuestion[]
  mock?: Omit<MockSettings, 'startedAt'>
}

export function useSessionStart(bankVersion: string) {
  const navigate = useNavigate()
  // A launcher page (/practice) should not stay in history, or Back would start the session again.
  const replaceHistory = useLocation().pathname === '/practice'
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const locked = useRef(false)

  async function start(questions: readonly PracticeQuestion[], replace?: StudySession, mock?: Omit<MockSettings, 'startedAt'>) {
    if (!questions.length || locked.current) return
    locked.current = true
    setBusy(true)
    setError(undefined)
    try {
      const session = createStudySession(bankVersion, mock ? questions : questions.slice(0, maxSessionQuestions))
      const result = await studyRepository.createSession(
        mock ? { ...session, mode: 'mock', mock: { ...mock, startedAt: session.createdAt } } : session,
        replace && { id: replace.id, version: replace.version },
      )
      if (result.kind === 'existing') {
        setConfirmation({ active: result.session, questions, mock })
      } else {
        setConfirmation(undefined)
        navigate(`/quiz/${result.session.id}`, { replace: replaceHistory })
      }
    } catch (reason) {
      setError(errorMessage(reason))
      if (reason instanceof StorageError && reason.code === 'conflict') setConfirmation(undefined)
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  return {
    busy,
    error,
    start,
    confirmation,
    dismiss: () => { if (!locked.current) setConfirmation(undefined) },
    resume: ({ id }: StudySession) => navigate(`/quiz/${id}`, { replace: replaceHistory }),
  }
}

export function SessionStartDialog({ start }: { start: ReturnType<typeof useSessionStart> }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const confirmation = start.confirmation

  useEffect(() => {
    if (confirmation && !dialog.current?.open) dialog.current?.showModal()
  }, [confirmation])

  if (!confirmation) return null

  return (
    <dialog
      className="study-confirm"
      ref={dialog}
      aria-labelledby="study-confirm-title"
      aria-describedby="study-confirm-description"
      onCancel={(event) => {
        event.preventDefault()
        start.dismiss()
      }}
    >
      <h2 id="study-confirm-title">새 연습을 시작할까요?</h2>
      <p id="study-confirm-description">진행 중인 연습을 종료합니다. 이미 제출한 답과 채점 결과는 저장돼요.</p>
      {start.error && <p role="alert">{start.error}</p>}
      <div className="study-confirm-actions">
        <button type="button" disabled={start.busy} onClick={start.dismiss}>취소</button>
        <button type="button" disabled={start.busy} onClick={() => start.resume(confirmation.active)}>이어 풀기</button>
        <button
          type="button"
          disabled={start.busy}
          onClick={() => { void start.start(confirmation.questions, confirmation.active, confirmation.mock) }}
        >종료하고 시작</button>
      </div>
    </dialog>
  )
}
