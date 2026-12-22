import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { searchCatalog } from '../domain/catalog'
import type { StudySession } from '../domain/models'
import { origins as allOrigins, parseClientNeed, parseDifficulty, parseOrigin } from '../domain/question-labels'
import { maxSessionQuestions } from '../domain/study'
import { BankView } from '../features/study-views'
import { WordOfTheDay } from '../features/vocab/word-of-day'
import type { QuestionKind } from '../features/study-views'
import { studyRepository } from '../storage/studyRepository'
import { SessionStartDialog, useSessionStart } from './session-start'
import { useQuestionLanguage } from './question-language'
import { summarizeQuestion } from './study-bank'
import type { StudyBank } from './study-bank'
import { errorMessage, Notice, Screen } from './study-screen'

const defaultCount = 10

export function BankPage({ bank }: { bank: StudyBank }) {
  const [params, setParams] = useSearchParams()
  const start = useSessionStart(bank.bankVersion)
  const [active, setActive] = useState<StudySession | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string>()
  const [loadVersion, setLoadVersion] = useState(0)
  const search = params.get('q') ?? ''
  const requestedCategory = params.get('category')
  const category = bank.practiceCategories.some(({ id }) => id === requestedCategory) ? requestedCategory ?? '' : ''
  const topicId = params.get('topic')
  const topic = bank.practiceTopics.find(({ id }) => id === topicId)
  const requestedKind = params.get('kind')
  const kind: QuestionKind | '' = requestedKind === 'single_select' || requestedKind === 'multiple_select' ? requestedKind : ''
  const [requestedCount, setRequestedCount] = useState(defaultCount)
  const difficulty = parseDifficulty(params.get('level')) ?? ''
  const origin = parseOrigin(params.get('origin')) ?? ''
  const need = parseClientNeed(params.get('need')) ?? ''
  const bankOrigins = allOrigins.filter((value) => bank.practiceQuestions.some((question) => question.origin === value))
  const [language, setLanguage] = useQuestionLanguage()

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

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const matches = searchCatalog(bank.practiceCatalog, search, category)
    .filter(({ question }) => !topic || question.topicIds.includes(topic.id))
    .filter(({ question }) => !kind || question.kind === kind)
    .filter(({ question }) => !difficulty || question.difficulty === difficulty)
    .filter(({ question }) => !origin || question.origin === origin)
    .filter(({ question }) => !need || question.clientNeed === need)
  const count = Math.min(requestedCount, matches.length, maxSessionQuestions)
  const begin = () => { void start.start(matches.slice(0, count).map(({ question }) => question)) }
  const resume = active && {
    position: active.items.findIndex((item) => item.id === active.currentItemId) + 1,
    total: active.items.length,
  }

  return (
    <Screen view="bank">
      <BankView
        questions={matches.map((entry) => summarizeQuestion(bank, entry, language))}
        language={language}
        onLanguage={setLanguage}
        extra={<WordOfTheDay questions={bank.practiceQuestions} />}
        filters={{
          search,
          category,
          kind,
          difficulty,
          origin,
          need,
          origins: bankOrigins,
          topic: topic?.title.ko,
          categories: bank.practiceCategories,
          count,
          onSearch: (value) => setFilter('q', value),
          onCategory: (value) => setFilter('category', value),
          onKind: (value) => setFilter('kind', value),
          onDifficulty: (value) => setFilter('level', value ? String(value) : ''),
          onOrigin: (value) => setFilter('origin', value),
          onNeed: (value) => setFilter('need', value),
          onClearTopic: () => setFilter('topic', ''),
          onCount: setRequestedCount,
          onReset: () => {
            setParams({}, { replace: true })
            setRequestedCount(defaultCount)
          },
        }}
        resume={resume ?? undefined}
        onResume={active ? () => start.resume(active) : undefined}
        onStart={begin}
        onStartNew={begin}
        onStartQuestion={(id) => {
          const match = matches.find(({ question }) => question.id === id)
          if (match) void start.start([match.question])
        }}
        busy={loading || start.busy}
        error={loadError ?? (start.confirmation ? undefined : start.error)}
      />
      {loadError && <Notice onRetry={retryLoad}>브라우저의 학습 저장소를 다시 확인할 수 있어요.</Notice>}
      <SessionStartDialog start={start} />
    </Screen>
  )
}
