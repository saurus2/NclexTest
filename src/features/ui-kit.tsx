import type { ReactNode } from 'react'
import '../styles/ui-kit.css'

/** The gradient page header used across the redesigned screens. */
export function Hero({ eyebrow, title, children, aside, headingRef }: {
  eyebrow: string; title: string; children?: ReactNode; aside?: ReactNode; headingRef?: React.Ref<HTMLHeadingElement>
}) {
  return (
    <header className="ui-hero">
      <div className="ui-hero-main">
        <p className="ui-eyebrow">{eyebrow}</p>
        <h1 tabIndex={-1} ref={headingRef}>{title}</h1>
        {children}
      </div>
      {aside && <div className="ui-hero-aside">{aside}</div>}
    </header>
  )
}

export function StatTiles({ items, label }: { label: string; items: { value: ReactNode; label: string; hint?: string; onClick?: () => void; active?: boolean }[] }) {
  return (
    <ul className="ui-stats" aria-label={label}>
      {items.map((item) => (
        <li key={item.label}>
          {item.onClick
            ? <button type="button" className={`ui-stat${item.active ? ' active' : ''}`} aria-pressed={item.active} onClick={item.onClick}><strong>{item.value}</strong><span>{item.label}</span>{item.hint && <small>{item.hint}</small>}</button>
            : <div className="ui-stat"><strong>{item.value}</strong><span>{item.label}</span>{item.hint && <small>{item.hint}</small>}</div>}
        </li>
      ))}
    </ul>
  )
}

/** A light progress ring for dark (gradient) or light backgrounds. */
export function ProgressRing({ percent, label, center, sub, onDark = false, size = 112 }: { percent: number; label: string; center: ReactNode; sub?: ReactNode; onDark?: boolean; size?: number }) {
  const radius = 42
  const length = 2 * Math.PI * radius
  const value = Math.max(0, Math.min(100, percent))
  return (
    <figure className={`ui-ring${onDark ? ' on-dark' : ''}`} style={{ width: size }}>
      <svg viewBox="0 0 100 100" role="img" aria-label={label} width={size} height={size}>
        <circle className="ui-ring-track" cx="50" cy="50" r={radius} />
        {value > 0 && <circle className="ui-ring-value" cx="50" cy="50" r={radius} strokeDasharray={`${length * value / 100} ${length}`} transform="rotate(-90 50 50)" />}
      </svg>
      <figcaption aria-hidden="true"><strong>{center}</strong>{sub && <span>{sub}</span>}</figcaption>
    </figure>
  )
}

/** One 100% bar split into labelled segments, with a text legend. */
export function StackBar({ segments, label }: { label: string; segments: { key: string; label: string; value: number; color: string }[] }) {
  const total = segments.reduce((sum, { value }) => sum + value, 0)
  return (
    <div className="ui-stackbar">
      <div className="ui-stackbar-track" role="img" aria-label={`${label}: ${segments.map(({ label: name, value }) => `${name} ${value}`).join(', ')}`}>
        {total > 0 && segments.filter(({ value }) => value > 0).map(({ key, value, color }) => <span key={key} style={{ flexGrow: value, background: color }} />)}
      </div>
      <ul className="ui-legend" aria-hidden="true">
        {segments.map(({ key, label: name, value, color }) => <li key={key}><i style={{ background: color }} />{name} <b>{value}</b></li>)}
      </ul>
    </div>
  )
}
