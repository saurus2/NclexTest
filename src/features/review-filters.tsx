import { useState } from 'react'
import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { clientNeeds, difficultyLabels } from '../domain/question-labels'
import {
  activeCount, applyFilter, countBy, emptyFilter, groupLabels, kindLabels, parseFilter, periodLabels, resultLabels, sortLabels, writeFilter,
} from '../domain/review-filter'
import type { ReviewFilter, ReviewGroup, ReviewPeriod, ReviewRow, ReviewSort } from '../domain/review-filter'
import '../styles/review-filters.css'

export function useReviewFilter(): [ReviewFilter, (next: ReviewFilter) => void] {
  const [params, setParams] = useSearchParams()
  return [parseFilter(params), (next) => setParams(writeFilter(params, next), { replace: true })]
}

type ListKey = 'cat' | 'need' | 'level' | 'kind' | 'result'

function ChipGroup({ title, field, options, filter, rows, now, onChange }: {
  title: string
  field: ListKey
  options: { value: string; label: string }[]
  filter: ReviewFilter
  rows: readonly ReviewRow[]
  now: number
  onChange: (next: ReviewFilter) => void
}) {
  // Counts ignore this group's own selection, so each chip shows what choosing it would add.
  const counts = countBy(applyFilter(rows, filter, now, field), field)
  const shown = options.filter(({ value }) => counts.get(value) || filter[field].includes(value))
  if (shown.length < 2 && !filter[field].length) return null
  return (
    <fieldset className="review-chips">
      <legend>{title}</legend>
      {shown.map(({ value, label }) => {
        const on = filter[field].includes(value)
        return (
          <button
            key={value} type="button" className="review-chip" aria-pressed={on}
            onClick={() => onChange({ ...filter, [field]: on ? filter[field].filter((item) => item !== value) : [...filter[field], value] })}
          >
            {on && <span aria-hidden="true">✓ </span>}{label} <span className="review-chip-count">{counts.get(value) ?? 0}</span>
          </button>
        )
      })}
    </fieldset>
  )
}

/**
 * Search, multi-select filters, sort and grouping for a review list. State lives in the URL,
 * so a filtered list survives reload and the back button.
 */
export function ReviewFilterBar({ rows, filter, onChange, now, categories, groups, total, extraGroups = [], children }: {
  rows: readonly ReviewRow[]
  filter: ReviewFilter
  onChange: (next: ReviewFilter) => void
  now: number
  categories: readonly { id: string; label: string }[]
  /** Groups to choose from, besides "none". */
  groups: readonly ReviewGroup[]
  /** Rows after filtering, for the summary line. */
  total: number
  extraGroups?: readonly ReviewGroup[]
  children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const active = activeCount(filter)
  const chips: { key: ListKey; value: string; label: string }[] = [
    ...filter.cat.map((value) => ({ key: 'cat' as const, value, label: categories.find(({ id }) => id === value)?.label ?? value })),
    ...filter.need.map((value) => ({ key: 'need' as const, value, label: clientNeeds.find(({ id }) => id === value)?.label ?? value })),
    ...filter.level.map((value) => ({ key: 'level' as const, value, label: difficultyLabels[Number(value) as 1 | 2 | 3] ?? value })),
    ...filter.kind.map((value) => ({ key: 'kind' as const, value, label: kindLabels[value as ReviewRow['kind']] ?? value })),
    ...filter.result.map((value) => ({ key: 'result' as const, value, label: resultLabels[value as ReviewRow['result']] ?? value })),
  ]
  const common = { filter, rows, now, onChange }
  const has = (key: ListKey, value: string) => filter[key].includes(value)
  const flip = (key: ListKey, value: string) => onChange({ ...filter, [key]: has(key, value) ? filter[key].filter((item) => item !== value) : [...filter[key], value] })
  // One-tap shortcuts for the filters people reach for most; the rest live under 필터·정렬.
  const presets = [
    { label: '최근 7일', on: filter.period === '7', toggle: () => onChange({ ...filter, period: filter.period === '7' ? 'all' : '7' }) },
    { label: '어려운 문제', on: has('level', '3'), toggle: () => flip('level', '3') },
    { label: '틀림만', on: has('result', 'wrong'), toggle: () => flip('result', 'wrong') },
    { label: '복수 선택', on: has('kind', 'multiple_select'), toggle: () => flip('kind', 'multiple_select') },
  ]
  return (
    <div className="review-filters">
      <div className="review-filter-top">
        <label className="review-search">
          <span className="study-visually-hidden">복습 목록 검색</span>
          <input type="search" placeholder="주제·문제 검색" value={filter.q} onChange={(event) => onChange({ ...filter, q: event.target.value })} />
        </label>
        <button type="button" className="review-filter-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          필터·정렬{active ? ` (${active})` : ''} <span aria-hidden="true">{open ? '▴' : '▾'}</span>
        </button>
      </div>
      <div className="review-presets" role="group" aria-label="빠른 필터">
        {presets.map(({ label, on, toggle }) => (
          <button key={label} type="button" className="review-chip" aria-pressed={on} onClick={toggle}>{label}</button>
        ))}
      </div>
      {open && (
        <div className="review-filter-panel" role="region" aria-label="필터">
          <div className="review-filter-row">
            <label>
              <span>정렬</span>
              <select value={filter.sort} onChange={(event) => onChange({ ...filter, sort: event.target.value as ReviewSort })}>
                {Object.entries(sortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <div className="review-group-tabs" role="radiogroup" aria-label="묶어 보기">
              {(['none', ...groups, ...extraGroups] as ReviewGroup[]).map((value) => (
                <label key={value} className={filter.group === value ? 'active' : undefined}>
                  <input type="radio" name="review-group" checked={filter.group === value} onChange={() => onChange({ ...filter, group: value })} />
                  {value === 'none' ? '목록' : groupLabels[value]}
                </label>
              ))}
            </div>
          </div>
          <ChipGroup title="분야" field="cat" options={categories.map(({ id, label }) => ({ value: id, label }))} {...common} />
          <ChipGroup title="출제 영역" field="need" options={clientNeeds.map(({ id, label }) => ({ value: id, label }))} {...common} />
          <ChipGroup title="난이도" field="level" options={([1, 2, 3] as const).map((value) => ({ value: String(value), label: difficultyLabels[value] }))} {...common} />
          <ChipGroup title="문항 유형" field="kind" options={Object.entries(kindLabels).map(([value, label]) => ({ value, label }))} {...common} />
          <ChipGroup title="최근 결과" field="result" options={Object.entries(resultLabels).map(([value, label]) => ({ value, label }))} {...common} />
          <fieldset className="review-chips">
            <legend>기간 (마지막으로 푼 날)</legend>
            {(Object.keys(periodLabels) as ReviewPeriod[]).map((value) => (
              <button key={value} type="button" className="review-chip" aria-pressed={filter.period === value} onClick={() => onChange({ ...filter, period: value })}>
                {periodLabels[value]}
              </button>
            ))}
          </fieldset>
        </div>
      )}
      {(chips.length > 0 || filter.period !== 'all' || filter.q) && (
        <div className="review-active" aria-label="적용한 필터">
          {chips.map(({ key, value, label }) => (
            <button key={`${key}-${value}`} type="button" className="review-chip review-chip-on" onClick={() => onChange({ ...filter, [key]: filter[key].filter((item) => item !== value) })}>
              {label} <span aria-hidden="true">✕</span><span className="study-visually-hidden"> 필터 해제</span>
            </button>
          ))}
          {filter.period !== 'all' && (
            <button type="button" className="review-chip review-chip-on" onClick={() => onChange({ ...filter, period: 'all' })}>{periodLabels[filter.period]} <span aria-hidden="true">✕</span></button>
          )}
          <button type="button" className="review-reset" onClick={() => onChange({ ...emptyFilter, sort: filter.sort, group: filter.group })}>모두 해제</button>
        </div>
      )}
      <p className="review-summary" role="status">{total === rows.length ? `${rows.length}문항` : `${rows.length}문항 중 ${total}문항`}</p>
      {children}
    </div>
  )
}
