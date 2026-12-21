import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { latestIncorrectIds } from '../domain/catalog'
import type { Attempt, Bookmark } from '../domain/models'
import { CategoryBars, categoryColor, ReviewDashboard } from '../features/review-dashboard'
import { maxSessionQuestions } from '../domain/study'
import { ReviewFilterBar, useReviewFilter } from '../features/review-filters'
import { countBy } from '../domain/review-filter'
import { ReviewView } from '../features/study-views'
import { StudyStorage } from '../features/study-storage'
import { useNotes } from '../storage/notes'
import { studyRepository } from '../storage/studyRepository'
import { buildReviewRows, viewRows } from './review-rows'
import { SessionStartDialog, useSessionStart } from './session-start'
import type { StudyBank } from './study-bank'
import { errorMessage, Notice, Screen } from './study-screen'

export function ReviewPage({ bank }: { bank: StudyBank }) {
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab')
  const tab = tabParam === 'bookmarked' || tabParam === 'notes' ? tabParam : 'incorrect'
  const notes = useNotes()
  const [filter, setFilter] = useReviewFilter()
  const [saved, setSaved] = useState<{ bookmarks: Bookmark[]; latest: Attempt[]; history: Attempt[]; now: number }>()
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
      studyRepository.listStudyHistory().then(({ attempts }) => attempts, () => []),
    ]).then(
      ([bookmarks, latest, history]) => { if (current) setSaved({ bookmarks, latest, history, now: Date.now() }) },
      (reason: unknown) => { if (current) setLoadError(errorMessage(reason)) },
    )
    return () => { current = false }
  }, [bank, loadVersion])

  async function removeBookmarks(ids: readonly string[]) {
    setRemoving(true)
    setBookmarkError(undefined)
    try {
      for (const id of ids) await studyRepository.setBookmark(id, false)
      const gone = new Set(ids)
      setSaved((value) => value && { ...value, bookmarks: value.bookmarks.filter(({ questionId }) => !gone.has(questionId)) })
    } catch (reason) {
      setBookmarkError(errorMessage(reason))
    } finally {
      setRemoving(false)
    }
  }

  const view = useMemo(() => {
    if (!saved) return undefined
    const incorrect = latestIncorrectIds(saved.latest)
    const sources = tab === 'bookmarked'
      ? [...saved.bookmarks].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(({ questionId, createdAt }) => ({ id: questionId, bookmarkedAt: Date.parse(createdAt) || undefined }))
      : tab === 'notes'
        ? Object.entries(notes).sort(([, a], [, b]) => b.updatedAt.localeCompare(a.updatedAt)).map(([id]) => ({ id }))
        : bank.catalog.filter(({ question }) => incorrect.has(question.id)).map(({ question }) => ({ id: question.id }))
    const built = buildReviewRows(bank, sources, saved.history.length ? saved.history : saved.latest)
    return { built, ...viewRows(built, sources.map(({ id }) => id), filter, saved.now), total: sources.length }
  }, [bank, saved, tab, filter, notes])

  const mastered = tab === 'bookmarked' && view ? [...view.built.mastered] : []
  const summary = useMemo(() => {
    if (!saved || !view) return undefined
    // Questions missed before and answered right in the last 7 days.
    const byQuestion = new Map<string, Attempt[]>()
    for (const attempt of saved.history) {
      const list = byQuestion.get(attempt.questionId)
      if (list) list.push(attempt)
      else byQuestion.set(attempt.questionId, [attempt])
    }
    const weekAgo = saved.now - 7 * 86_400_000
    let fixed = 0
    for (const list of byQuestion.values()) {
      const sorted = [...list].sort((left, right) => left.submittedAt.localeCompare(right.submittedAt))
      const last = sorted[sorted.length - 1]
      if (last.outcome === 'correct' && Date.parse(last.submittedAt) >= weekAgo && sorted.some(({ outcome }) => outcome === 'incorrect')) fixed += 1
    }
    const labels = new Map(view.built.rows.map(({ categoryKey, categoryLabel }) => [categoryKey, categoryLabel]))
    return {
      incorrect: latestIncorrectIds(saved.latest).size,
      bookmarks: saved.bookmarks.length,
      notes: Object.keys(notes).length,
      fixed,
      byCategory: [...countBy(view.built.rows, 'cat')].sort((left, right) => right[1] - left[1])
        .map(([key, value]) => ({ key, value, label: labels.get(key) ?? key, color: categoryColor(key) })),
    }
  }, [saved, view, notes])

  return (
    <Screen view="review">
      <ReviewView
        tab={tab}
        onTab={(value) => setParams({ tab: value })}
        entries={view?.entries ?? []}
        groups={view?.groups}
        totalCount={view?.total}
        dashboard={summary && (
          <ReviewDashboard
            label="복습 요약"
            tiles={[
              { value: summary.incorrect, label: '남은 틀린 문제' },
              { value: summary.fixed, label: '이번 주 다시 맞힌 문제' },
              { value: summary.bookmarks, label: '북마크한 문제' },
              { value: summary.notes, label: '메모한 문제' },
            ]}
          >
            <CategoryBars
              label={`${tab === 'incorrect' ? '틀린 문제' : tab === 'notes' ? '메모한 문제' : '북마크'} 분야별`}
              items={summary.byCategory}
              active={filter.cat}
              onPick={(key) => setFilter({ ...filter, cat: filter.cat.length === 1 && filter.cat[0] === key ? [] : [key] })}
            />
            {tab === 'incorrect' && view && view.built.rows.length > 1 && (
              <button type="button" className="study-button study-button-secondary review-most-missed" disabled={start.busy} onClick={() => {
                const ids = [...view.built.rows].sort((left, right) => right.misses - left.misses).slice(0, maxSessionQuestions).map(({ id }) => id)
                const byId = new Map(bank.questions.map((question) => [question.id, question]))
                void start.start(ids.flatMap((id) => { const question = byId.get(id); return question ? [question] : [] }))
              }}>
                많이 틀린 순으로 {Math.min(view.built.rows.length, maxSessionQuestions)}문항 풀기 <span aria-hidden="true">→</span>
              </button>
            )}
          </ReviewDashboard>
        )}
        filterBar={view && view.total > 0 && (
          <ReviewFilterBar
            rows={view.built.rows}
            filter={filter}
            onChange={setFilter}
            now={saved?.now ?? Date.now()}
            categories={bank.categories}
            groups={['category', 'date', 'level', 'need', 'result']}
            total={view.filtered.length}
          />
        )}
        busy={(!saved && !loadError) || start.busy || removing}
        error={loadError ?? bookmarkError ?? (start.confirmation ? undefined : start.error)}
        onStart={(ids) => {
          const byId = new Map(bank.questions.map((question) => [question.id, question]))
          void start.start(ids.flatMap((id) => {
            const question = byId.get(id)
            return question ? [question] : []
          }))
        }}
        onRemoveBookmark={(id) => { void removeBookmarks([id]) }}
        masteredCount={mastered.length}
        onCleanMastered={() => {
          if (window.confirm(`최근 2번 연속 맞힌 북마크 ${mastered.length}개를 북마크에서 뺄까요? 풀이 기록은 그대로 남아요.`)) void removeBookmarks(mastered)
        }}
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
