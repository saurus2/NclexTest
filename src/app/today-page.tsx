import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Attempt } from '../domain/models'
import { buildTodayReview, todayReviewLimit, upcomingReviews } from '../domain/today-review'
import { weakAreaQuestions, weakAreas } from '../domain/weak-areas'
import type { TodayReviewItem } from '../domain/today-review'
import { ReviewDashboard, WeekForecast } from '../features/review-dashboard'
import { ReviewFilterBar, useReviewFilter } from '../features/review-filters'
import { TodayReviewView } from '../features/today-review'
import type { TodayReviewEntry } from '../features/today-review'
import { buildReviewRows, viewRows } from './review-rows'
import { studyRepository } from '../storage/studyRepository'
import { SessionStartDialog, useSessionStart } from './session-start'
import { summarizeQuestion } from './study-bank'
import type { StudyBank } from './study-bank'
import { errorMessage, Screen } from './study-screen'

interface ReviewSnapshot {
  attempts: Attempt[]
  history: Attempt[]
  today: Date
}

function reasonLabel(reason: TodayReviewItem['reason']) {
  switch (reason.kind) {
    case 'incorrect':
      return '최근 풀이에서 오답'
    case 'due': {
      const [, month, day] = reason.dueDay.split('-')
      return `복습 예정일 도달 · ${Number(month)}월 ${Number(day)}일${reason.intervalDays && reason.intervalDays > 1 ? ` (${reason.intervalDays}일 간격)` : ''}`
    }
    case 'new':
      return '아직 풀지 않은 문제'
  }
}

export function TodayPage({ bank }: { bank: StudyBank }) {
  const navigate = useNavigate()
  const start = useSessionStart(bank.bankVersion)
  const [snapshot, setSnapshot] = useState<ReviewSnapshot>()
  const [loadError, setLoadError] = useState<string>()
  const [loadVersion, setLoadVersion] = useState(0)

  useEffect(() => {
    let generation = 0
    let midnightTimer: number

    function refresh() {
      const request = ++generation
      Promise.all([
        studyRepository.getLatestAttempts(bank.practiceQuestions),
        studyRepository.listStudyHistory().then(({ attempts }) => attempts, () => []),
      ]).then(
        ([attempts, history]) => {
          if (request !== generation) return
          setSnapshot({ attempts, history, today: new Date() })
          setLoadError(undefined)
        },
        (reason: unknown) => {
          if (request === generation) setLoadError(errorMessage(reason))
        },
      )
    }

    function scheduleMidnight() {
      const now = new Date()
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      midnightTimer = window.setTimeout(() => {
        refresh()
        scheduleMidnight()
      }, tomorrow.getTime() - now.getTime())
    }

    refresh()
    scheduleMidnight()
    window.addEventListener('focus', refresh)
    return () => {
      generation++
      window.clearTimeout(midnightTimer)
      window.removeEventListener('focus', refresh)
    }
  }, [bank, loadVersion])

  const [filter, setFilter] = useReviewFilter()
  const view = useMemo(() => {
    if (!snapshot) return undefined
    // Every missed and due question stays on the list as it grows; new questions only top it up to the daily size.
    // Full history gives the correct-answer streak behind the 1/3/7/14/30-day schedule.
    const all = buildTodayReview(bank.practiceQuestions, snapshot.history.length ? snapshot.history : snapshot.attempts, snapshot.today, bank.practiceQuestions.length)
    const owed = all.filter(({ reason }) => reason.kind !== 'new')
    const items = [...owed, ...all.filter(({ reason }) => reason.kind === 'new').slice(0, Math.max(0, todayReviewLimit - owed.length))]
    const catalog = new Map(bank.practiceCatalog.map((entry) => [entry.question.id, entry]))
    const reasonGroup = { incorrect: '1 오답', due: '2 복습 예정', new: '3 새 문항' } as const
    const sources = items.map(({ question, reason }) => ({ id: question.id, reasonKey: reasonGroup[reason.kind], reasonLabel: reasonGroup[reason.kind].slice(2) }))
    const built = buildReviewRows(bank, sources, snapshot.history.length ? snapshot.history : snapshot.attempts)
    const shown = viewRows(built, sources.map(({ id }) => id), filter, snapshot.today.getTime())
    const byItem = new Map(items.flatMap(({ question, reason }) => {
      const entry = catalog.get(question.id)
      const tags = built.entries.get(question.id)?.tags
      return entry ? [[question.id, { question: summarizeQuestion(bank, entry), kind: reason.kind, reason: reasonLabel(reason), tags }] as const] : []
    }))
    const toToday = (ids: readonly string[]) => ids.flatMap((id) => { const entry = byItem.get(id); return entry ? [entry] : [] }) as TodayReviewEntry[]
    return {
      built,
      shown,
      total: items.length,
      all: items.map(({ reason }) => ({ kind: reason.kind })),
      byId: new Map(items.map(({ question }) => [question.id, question])),
      entries: toToday(shown.filtered.map(({ id }) => id)),
      groups: shown.groups.map(({ key, label, entries }) => ({ key, label, entries: toToday(entries.map(({ id }) => id)) })),
    }
  }, [bank, snapshot, filter])
  const entries = view?.entries ?? []
  const byId = view?.byId ?? new Map()
  const forecast = useMemo(() => snapshot ? upcomingReviews(bank.practiceQuestions, snapshot.history.length ? snapshot.history : snapshot.attempts, snapshot.today) : [], [bank, snapshot])
  const weak = useMemo(() => snapshot ? weakAreas(bank.practiceQuestions, snapshot.attempts).slice(0, 3) : [], [bank, snapshot])

  return (
    <Screen view="today">
      <TodayReviewView
        entries={entries}
        groups={view?.groups}
        totalCount={view?.total}
        dashboard={view && (() => {
          const kinds = { incorrect: 0, due: 0, new: 0 }
          for (const { kind } of view.all) kinds[kind] += 1
          return (
            <ReviewDashboard
              label="오늘 복습 요약"
              tiles={[
                { value: view.total, label: '오늘 할 문항', hint: `약 ${Math.max(1, Math.round(view.total * 1.2))}분` },
                { value: kinds.incorrect, label: '틀린 문제' },
                { value: kinds.due, label: '복습할 때가 된 문제', hint: '1·3·7·14·30일 간격' },
                { value: kinds.new, label: '새로 풀 문제' },
              ]}
              bar={{ label: '오늘 할 일 구성', segments: [
                { key: 'incorrect', label: '틀린 문제', value: kinds.incorrect, color: '#c0392b' },
                { key: 'due', label: '복습 예정', value: kinds.due, color: '#c2185b' },
                { key: 'new', label: '새 문제', value: kinds.new, color: '#0f766e' },
              ] }}
            >
              {forecast.length > 0 && <WeekForecast days={forecast} />}
            </ReviewDashboard>
          )
        })()}
        filterBar={view && snapshot && (
          <ReviewFilterBar
            rows={view.built.rows}
            filter={filter}
            onChange={setFilter}
            now={snapshot.today.getTime()}
            categories={bank.practiceCategories}
            groups={['reason', 'category', 'level', 'need', 'date']}
            total={view.shown.filtered.length}
          />
        )}
        busy={start.busy}
        loading={!snapshot && !loadError}
        error={loadError ?? (start.confirmation ? undefined : start.error)}
        onBank={() => navigate('/')}
        onStart={(ids) => {
          void start.start(ids.flatMap((id) => {
            const question = byId.get(id)
            return question ? [question] : []
          }))
        }}
        onRetry={loadError ? () => {
          setLoadError(undefined)
          setLoadVersion((version) => version + 1)
        } : undefined}
      />
      {weak.length > 0 && snapshot && (
        <section className="study-weak-areas" aria-labelledby="weak-areas-heading">
          <h2 id="weak-areas-heading">취약 영역</h2>
          <p>최근 풀이 기준으로 득점률이 낮은 NCSBN 출제 영역이에요. 틀린 문제부터 모아 연습해요. <a href="#/stats">내 학습 분석에서 자세히 보기</a></p>
          <ul>
            {weak.map((area) => (
              <li key={area.need}>
                <span><strong>{area.label}</strong> {area.percent}% · {area.count}문항 풀이</span>
                <button className="study-button study-button-secondary" type="button" disabled={start.busy} onClick={() => {
                  void start.start(weakAreaQuestions(bank.practiceQuestions, [area.need], snapshot.attempts, 10))
                }}>이 영역 연습</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <SessionStartDialog start={start} />
    </Screen>
  )
}
