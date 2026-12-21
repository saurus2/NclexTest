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
