import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { latestIncorrectIds } from '../domain/catalog'
import type { Attempt, Bookmark } from '../domain/models'
import { ReviewView } from '../features/study-views'
import { StudyStorage } from '../features/study-storage'
import { studyRepository } from '../storage/studyRepository'
import { SessionStartDialog, useSessionStart } from './session-start'
import { summarizeQuestion } from './study-bank'
import type { StudyBank } from './study-bank'
import { errorMessage, Notice, Screen } from './study-screen'

export function ReviewPage({ bank }: { bank: StudyBank }) {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'bookmarked' ? 'bookmarked' : 'incorrect'
  const [saved, setSaved] = useState<{ bookmarks: Bookmark[]; attempts: Attempt[] }>()
  const [loadVersion, setLoadVersion] = useState(0)
  const [loadError, setLoadError] = useState<string>()
  const [bookmarkError, setBookmarkError] = useState<string>()
  const [removing, setRemoving] = useState(false)
  const start = useSessionStart(bank.bankVersion)

  useEffect(() => {
    let current = true
    Promise.all([
      studyRepository.listBookmarks(),
      studyRepository.getLatestAttempts(bank.questions),
    ]).then(
      ([bookmarks, attempts]) => { if (current) setSaved({ bookmarks, attempts }) },
      (reason: unknown) => { if (current) setLoadError(errorMessage(reason)) },
    )
    return () => { current = false }
  }, [bank, loadVersion])

  async function removeBookmark(id: string) {
    setRemoving(true)
    setBookmarkError(undefined)
    try {
      await studyRepository.setBookmark(id, false)
      setSaved((value) => value && {
        ...value,
        bookmarks: value.bookmarks.filter((bookmark) => bookmark.questionId !== id),
      })
    } catch (reason) {
      setBookmarkError(errorMessage(reason))
    } finally {
      setRemoving(false)
    }
  }

  const incorrect = latestIncorrectIds(saved?.attempts ?? [])
  const entries = tab === 'bookmarked'
    ? (saved?.bookmarks ?? []).map(({ questionId }) => {
        const entry = bank.catalog.find(({ question }) => question.id === questionId)
        return {
          id: questionId,
          question: entry && summarizeQuestion(bank, entry),
          unavailableLabel: '현재 은행에서 제공하지 않는 문항',
        }
      })
    : bank.catalog.filter(({ question }) => incorrect.has(question.id)).map((entry) => ({
        id: entry.question.id,
        question: summarizeQuestion(bank, entry),
      }))

  return (
    <Screen view="review">
      <ReviewView
        tab={tab}
        onTab={(value) => setParams({ tab: value })}
        entries={entries}
        busy={(!saved && !loadError) || start.busy || removing}
        error={loadError ?? bookmarkError ?? (start.confirmation ? undefined : start.error)}
        onStart={(ids) => {
          const byId = new Map(bank.questions.map((question) => [question.id, question]))
          void start.start(ids.flatMap((id) => {
            const question = byId.get(id)
            return question ? [question] : []
          }))
        }}
        onRemoveBookmark={(id) => { void removeBookmark(id) }}
      />
      {loadError && (
        <Notice onRetry={() => {
          setLoadError(undefined)
          setLoadVersion((version) => version + 1)
        }}>복습 기록을 다시 불러올 수 있어요.</Notice>
      )}
      <StudyStorage />
      <SessionStartDialog start={start} />
    </Screen>
  )
}
