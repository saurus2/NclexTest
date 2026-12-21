import { useState } from 'react'
import type { ReactNode } from 'react'
import { categoryLook } from './category-look'
import { StackBar, StatTiles } from './ui-kit'

const toneColor: Record<string, string> = {
  teal: '#0f766e', pink: '#be185d', purple: '#7e22ce', blue: '#1d52c4', green: '#047857', amber: '#b45309', orange: '#c2410c', cyan: '#0e7490', slate: '#64748b',
}
export const categoryColor = (id: string) => toneColor[categoryLook[id]?.tone ?? 'slate']

/** The summary on top of 오늘 복습 and 오답·북마크: a few numbers, one bar, then the list. */
export function ReviewDashboard({ label, tiles, bar, children }: {
  label: string
  tiles: { value: ReactNode; label: string; hint?: string }[]
  bar?: { label: string; segments: { key: string; label: string; value: number; color: string }[] }
  children?: ReactNode
}) {
  return (
    <section className="review-dashboard" aria-label={label}>
      <StatTiles label={`${label} 숫자`} items={tiles} />
      {bar && bar.segments.some(({ value }) => value > 0) && (
        <div className="review-dashboard-bar">
          <p className="review-dashboard-bar-title">{bar.label}</p>
          <StackBar label={bar.label} segments={bar.segments} />
        </div>
      )}
      {children}
    </section>
  )
}

const weekdays = ['일', '월', '화', '수', '목', '금', '토']

/** Anki-style look ahead: how many reviews come back on each of the next seven days. */
export function WeekForecast({ days }: { days: { day: string; count: number }[] }) {
  const max = Math.max(1, ...days.map(({ count }) => count))
  const tomorrow = days[1]?.count ?? 0
  return (
    <div className="review-week">
      <p className="review-dashboard-bar-title">앞으로 7일 복습 예정 <span>· 내일 {tomorrow}문항</span></p>
      <ol className="review-week-bars" aria-label="앞으로 7일 복습 예정">
        {days.map(({ day, count }, index) => {
          const date = new Date(`${day}T00:00:00`)
          const label = index === 0 ? '오늘' : index === 1 ? '내일' : weekdays[date.getDay()]
          return (
            <li key={day} aria-label={`${label} ${count}문항`}>
              <span className="review-week-count" aria-hidden="true">{count || ''}</span>
              <span className="review-week-bar" aria-hidden="true"><span style={{ height: `${count / max * 100}%` }} /></span>
              <span className="review-week-day" aria-hidden="true">{label}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** One bar per category, most first; a tap filters the list to that category. */
export function CategoryBars({ label, items, active, onPick }: {
  label: string
  items: { key: string; label: string; value: number; color: string }[]
  active: readonly string[]
  onPick: (key: string) => void
}) {
  const max = Math.max(1, ...items.map(({ value }) => value))
  if (!items.length) return null
  return (
    <div className="review-cats">
      <p className="review-dashboard-bar-title">{label} <span>· 누르면 그 분야만 보기</span></p>
      <ul aria-label={label}>
        {items.map(({ key, label: name, value, color }) => (
          <li key={key}>
            <button type="button" aria-pressed={active.includes(key)} onClick={() => onPick(key)}>
              <span className="review-cats-name">{name}</span>
              <span className="review-cats-track" aria-hidden="true"><span style={{ width: `${value / max * 100}%`, background: color }} /></span>
              <span className="review-cats-count">{value}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Gmail-style pick-and-go: a sticky bar while any question is picked. */
export function SelectBar({ count, max, busy, onStart, onClear }: { count: number; max: number; busy?: boolean; onStart: () => void; onClear: () => void }) {
  if (!count) return null
  return (
    <div className="review-select-bar" role="region" aria-label="고른 문항">
      <p><strong>{count}</strong>문항 골랐어요{count >= max && <span> · 한 번에 {max}문항까지</span>}</p>
      <button type="button" className="review-reset" onClick={onClear}>선택 해제</button>
      <button type="button" className="study-button" disabled={busy} onClick={onStart}>고른 {count}문항 풀기 <span aria-hidden="true">→</span></button>
    </div>
  )
}

export function usePicked(max: number) {
  const [picked, setPicked] = useState<string[]>([])
  return {
    picked,
    has: (id: string) => picked.includes(id),
    full: picked.length >= max,
    toggle: (id: string) => setPicked((list) => list.includes(id) ? list.filter((item) => item !== id) : list.length >= max ? list : [...list, id]),
    clear: () => setPicked([]),
  }
}
