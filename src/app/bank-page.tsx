import { useEffect, useState } from 'react'
import { searchCatalog } from '../domain/catalog'
import type { StudySession } from '../domain/models'
import { maxSessionQuestions } from '../domain/study'
import { BankView } from '../features/study-views'
import type { QuestionKind } from '../features/study-views'
import { studyRepository } from '../storage/studyRepository'
import { SessionStartDialog, useSessionStart } from './session-start'
import { summarizeQuestion } from './study-bank'
import type { StudyBank } from './study-bank'
import { errorMessage, Notice, Screen } from './study-screen'

const defaultCount = 10

export function BankPage({ bank }: { bank: StudyBank }) {
  const start = useSessionStart(bank.bankVersion)
  const [active, setActive] = useState<StudySession | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string>()
  const [loadVersion, setLoadVersion] = useState(0)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [kind, setKind] = useState<QuestionKind | ''>('')
  const [requestedCount, setRequestedCount] = useState(defaultCount)

  useEffect(() => {
    let current = true
    studyRepository.getActiveSession().then(
      (session) => {
        if (!current) return
        setActive(session)
        setLoading(false)
      },
      (reason: unknown) => {
        if (!current) return
        setLoadError(errorMessage(reason))
        setLoading(false)
      },
    )
    return () => { current = false }
  }, [loadVersion])

  function retryLoad() {
    setLoadError(undefined)
    setLoading(true)
    setLoadVersion((version) => version + 1)
  }

  const matches = searchCatalog(bank.practiceCatalog, search, category)
    .filter(({ question }) => !kind || question.kind === kind)
  const count = Math.min(requestedCount, matches.length, maxSessionQuestions)
  const begin = () => { void start.start(matches.slice(0, count).map(({ question }) => question)) }
  const resume = active && {
    position: active.items.findIndex((item) => item.id === active.currentItemId) + 1,
    total: active.items.length,
  }

  return (
    <Screen view="bank">
      <BankView
        questions={matches.map((entry) => summarizeQuestion(bank, entry))}
        filters={{
          search,
          category,
          kind,
          categories: bank.practiceCategories,
          count,
          onSearch: setSearch,
          onCategory: setCategory,
          onKind: setKind,
          onCount: setRequestedCount,
          onReset: () => {
            setSearch('')
            setCategory('')
            setKind('')
            setRequestedCount(defaultCount)
          },
        }}
        resume={resume ?? undefined}
        onResume={active ? () => start.resume(active) : undefined}
        onStart={begin}
        onStartNew={begin}
        busy={loading || start.busy}
        error={loadError ?? (start.confirmation ? undefined : start.error)}
      />
      {loadError && <Notice onRetry={retryLoad}>브라우저의 학습 저장소를 다시 확인할 수 있어요.</Notice>}
      <SessionStartDialog start={start} />
    </Screen>
  )
}
