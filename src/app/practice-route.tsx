import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { practiceFor } from '../domain/weak-areas'
import { studyRepository } from '../storage/studyRepository'
import { SessionStartDialog, useSessionStart } from './session-start'
import type { StudyBank } from './study-bank'
import { Screen } from './study-screen'

/**
 * Launcher: /practice?topic=<concept>[,<concept>…] or /practice?ids=<question>,… starts a session right away
 * (missed questions first, then unseen) and replaces itself in history.
 */
export function PracticeRoute({ bank }: { bank: StudyBank }) {
  const [params] = useSearchParams()
  const start = useSessionStart(bank.bankVersion)
  const started = useRef(false)
  const [empty, setEmpty] = useState(false)
  const limit = Math.min(20, Math.max(1, Number(params.get('n')) || 10))
  const include = useMemo(() => {
    const topics = new Set((params.get('topic') ?? '').split(',').filter(Boolean))
    const ids = new Set((params.get('ids') ?? '').split(',').filter(Boolean))
    return (question: StudyBank['practiceQuestions'][number]) =>
      ids.has(question.id) || question.topicIds.some((id) => topics.has(id))
  }, [params])

  useEffect(() => {
    if (started.current) return
    started.current = true
    void studyRepository.getLatestAttempts(bank.practiceQuestions).catch(() => []).then((latest) => {
      const questions = practiceFor(bank.practiceQuestions, include, latest, limit)
      if (!questions.length) setEmpty(true)
      else void start.start(questions)
    })
  }, [bank, include, limit, start])

  return (
    <Screen view="bank">
      <section className="study-panel" aria-live="polite">
        {empty
          ? <><h1>관련 문제가 없어요</h1><p>이 개념에 연결된 공개 문항이 아직 없어요.</p><Link className="study-button" to="/">문제은행으로</Link></>
          : <p className="study-status" role="status">{start.error ?? '문제를 준비하고 있어요.'}</p>}
        {start.error && <Link className="study-button study-button-secondary" to="/">문제은행으로</Link>}
      </section>
      <SessionStartDialog start={start} />
    </Screen>
  )
}
