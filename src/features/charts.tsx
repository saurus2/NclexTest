import type { ReactNode } from 'react'
import '../styles/charts.css'

export interface Slice { key: string; label: string; value: number; color: string; /** Optional extra legend text. */ note?: string }

/** Start/length of each slice on a 0..1 ring, in order; zero slices are dropped. */
export function donutArcs(slices: readonly Slice[]) {
  const total = slices.reduce((sum, { value }) => sum + Math.max(0, value), 0)
  let start = 0
  return slices.filter(({ value }) => value > 0).map((slice) => {
    const length = total ? slice.value / total : 0
    const arc = { slice, start, length }
    start += length
    return arc
  })
}

const radius = 15.9155 // circumference 100 makes dash lengths percentages

/**
 * Accessible SVG donut: the picture is decorative-plus-summary (role="img" with a label),
 * and the legend below lists every value as text, so color is never the only carrier.
 */
export function Donut({ slices, label, center, sub, legend = true, size = 'md' }: {
  slices: readonly Slice[]
  label: string
  center?: ReactNode
  sub?: ReactNode
  legend?: boolean
  size?: 'sm' | 'md'
}) {
  const arcs = donutArcs(slices)
  const total = slices.reduce((sum, { value }) => sum + Math.max(0, value), 0)
  const summary = `${label}: ${slices.map(({ label: name, value }) => `${name} ${value}${total ? ` (${Math.round(value / total * 100)}%)` : ''}`).join(', ')}`
  return (
    <figure className={`chart-donut chart-donut-${size}`}>
      <div className="chart-donut-ring">
        <svg viewBox="0 0 42 42" role="img" aria-label={summary}>
          <circle cx="21" cy="21" r={radius} fill="none" stroke="#e7ecf2" strokeWidth="6" />
          {arcs.map(({ slice, start, length }) => (
            <circle
              key={slice.key}
              cx="21" cy="21" r={radius} fill="none"
              stroke={slice.color} strokeWidth="6"
              strokeDasharray={`${Math.max(0, length * 100 - (arcs.length > 1 ? .6 : 0))} ${100 - length * 100 + (arcs.length > 1 ? .6 : 0)}`}
              strokeDashoffset={25 - start * 100}
            />
          ))}
        </svg>
        {(center !== undefined || sub !== undefined) && (
          <div className="chart-donut-center" aria-hidden="true">
            {center !== undefined && <strong>{center}</strong>}
            {sub !== undefined && <span>{sub}</span>}
          </div>
        )}
      </div>
      {legend && (
        <figcaption>
          <ul className="chart-legend">
            {slices.map((slice) => (
              <li key={slice.key}>
                <span className="chart-swatch" style={{ background: slice.color }} aria-hidden="true" />
                <span className="chart-legend-label">{slice.label}</span>
                <span className="chart-legend-value">{slice.value}{total ? ` · ${Math.round(slice.value / total * 100)}%` : ''}{slice.note ? ` · ${slice.note}` : ''}</span>
              </li>
            ))}
          </ul>
        </figcaption>
      )}
    </figure>
  )
}

/** Score ring: one value out of 100 with the number in the middle. */
export function ScoreRing({ value, label, tone = 'accent', sub }: { value: number; label: string; tone?: 'accent' | 'good' | 'warn' | 'bad'; sub?: ReactNode }) {
  const color = { accent: '#3147a9', good: '#2f7d4f', warn: '#b7791f', bad: '#c0392b' }[tone]
  const clamped = Math.max(0, Math.min(100, value))
  return (
    <figure className="chart-donut chart-donut-md">
      <div className="chart-donut-ring">
        <svg viewBox="0 0 42 42" role="img" aria-label={`${label} ${clamped}%`}>
          <circle cx="21" cy="21" r={radius} fill="none" stroke="#e7ecf2" strokeWidth="6" />
          {clamped > 0 && <circle cx="21" cy="21" r={radius} fill="none" stroke={color} strokeWidth="6" strokeDasharray={`${clamped} ${100 - clamped}`} strokeDashoffset="25" />}
        </svg>
        <div className="chart-donut-center" aria-hidden="true"><strong>{clamped}%</strong>{sub !== undefined && <span>{sub}</span>}</div>
      </div>
      <figcaption className="chart-ring-caption">{label}</figcaption>
    </figure>
  )
}

/** Palette that stays distinguishable for common color-vision deficiencies (Okabe–Ito based). */
export const chartColors = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00', '#7a6a00', '#6b6f80']
export const resultColors = { correct: '#2f7d4f', partial: '#d39b2a', wrong: '#c0392b', unseen: '#c9d2dc' }
