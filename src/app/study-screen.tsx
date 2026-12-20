import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { StudyShell } from '../features/study-views'
import type { StudyView } from '../features/study-views'

export function Screen({ view, children }: { view: StudyView; children: ReactNode }) {
  const navigate = useNavigate()
  return (
    <StudyShell
      view={view}
      onBank={() => navigate('/')}
      onArchive={() => navigate('/archive')}
      onPdf={() => navigate('/pdf')}
      onMap={() => navigate('/study-map')}
      onSources={() => navigate('/sources')}
      onAuthor={() => navigate('/author')}
      onReview={() => navigate('/review?tab=incorrect')}
      onToday={() => navigate('/today')}
      onMock={() => navigate('/mock')}
      onPast={() => navigate('/past-exams')}
      onStats={() => navigate('/stats')}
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
