import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { StudyShell } from '../features/study-views'
import type { StudyView } from '../features/study-views'

/** `focus` hides the menu during a mock exam so a stray tap cannot leave it; one exit button stays. */
export function Screen({ view, children, focus = false }: { view: StudyView; children: ReactNode; focus?: boolean }) {
  const navigate = useNavigate()
  if (focus) {
    return <StudyShell view={view} onBank={() => navigate('/')} onExit={() => navigate('/mock')}>{children}</StudyShell>
  }
  return (
    <StudyShell
      view={view}
      onBank={() => navigate('/')}
      onArchive={() => navigate('/archive')}
      onPdf={import.meta.env.DEV ? () => navigate('/pdf') : undefined}
      onMap={() => navigate('/study-map')}
      onSources={import.meta.env.DEV ? () => navigate('/sources') : undefined}
      onAuthor={import.meta.env.DEV ? () => navigate('/author') : undefined}
      onReview={() => navigate('/review?tab=incorrect')}
      onToday={() => navigate('/today')}
      onMock={() => navigate('/mock')}
      onPast={() => navigate('/past-exams')}
      onStats={() => navigate('/stats')}
      onWords={() => navigate('/words')}
    >
      {children}
    </StudyShell>
  )
}

export function Notice({
  children,
  onRetry,
  onBank,
}: {
  children: ReactNode
  onRetry?: () => void
  onBank?: () => void
}) {
  return (
    <section className="study-status">
      <p role={onRetry ? 'alert' : 'status'}>{children}</p>
      {onRetry && <button type="button" onClick={onRetry}>다시 시도</button>}
      {onBank && <button type="button" onClick={onBank}>문제은행으로</button>}
    </section>
  )
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '문제가 발생했어요. 다시 시도해 주세요.'
}
