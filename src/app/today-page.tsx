import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Attempt } from '../domain/models'
import { buildTodayReview, todayReviewLimit } from '../domain/today-review'
import { weakAreaQuestions, weakAreas } from '../domain/weak-areas'
import type { TodayReviewItem } from '../domain/today-review'
import { TodayReviewView } from '../features/today-review'
import { studyRepository } from '../storage/studyRepository'
import { SessionStartDialog, useSessionStart } from './session-start'
import { summarizeQuestion } from './study-bank'
import type { StudyBank } from './study-bank'
import { errorMessage, Screen } from './study-screen'

interface ReviewSnapshot {
  attempts: Attempt[]
  today: Date
}

function reasonLabel(reason: TodayReviewItem['reason']) {
  switch (reason.kind) {
    case 'incorrect':
      return '최근 풀이에서 오답'
    case 'due': {
      const [, month, day] = reason.dueDay.split('-')
      return `복습 예정일 도달 · ${Number(month)}월 ${Number(day)}일`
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
      studyRepository.getLatestAttempts(bank.practiceQuestions).then(
        (attempts) => {
          if (request !== generation) return
          setSnapshot({ attempts, today: new Date() })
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

  const { entries, byId } = useMemo(() => {
    const items = snapshot ? buildTodayReview(bank.practiceQuestions, snapshot.attempts, snapshot.today) : []
    const catalog = new Map(bank.practiceCatalog.map((entry) => [entry.question.id, entry]))
    return {
      byId: new Map(items.map(({ question }) => [question.id, question])),
      entries: items.flatMap(({ question, reason }) => {
        const entry = catalog.get(question.id)
        return entry ? [{ question: summarizeQuestion(bank, entry), kind: reason.kind, reason: reasonLabel(reason) }] : []
      }),
    }
  }, [bank, snapshot])
  const weak = useMemo(() => snapshot ? weakAreas(bank.practiceQuestions, snapshot.attempts).slice(0, 3) : [], [bank, snapshot])

  return (
    <Screen view="today">
      <TodayReviewView
        entries={entries}
        limit={todayReviewLimit}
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
