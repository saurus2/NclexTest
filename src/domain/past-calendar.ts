import type { DatedTopic } from './past-exams'

export interface DatedRecall { date: string | null }
export interface DayRecords<T, R> { topics: T[]; recalls: R[] }

export interface CalendarIndex<T, R> {
  /** Full dates (YYYY-MM-DD) to what was recalled that day. */
  days: Map<string, DayRecords<T, R>>
  /** Recalls that only give a month (YYYY-MM). */
  monthOnly: Map<string, R[]>
  undated: DayRecords<T, R>
  /** Every full date with records, oldest first. */
  recordDays: string[]
}

const fullDate = /^\d{4}-\d{2}-\d{2}$/
const monthDate = /^\d{4}-\d{2}$/

export function indexByDay<T extends DatedTopic, R extends DatedRecall>(topics: readonly T[], recalls: readonly R[]): CalendarIndex<T, R> {
  const days = new Map<string, DayRecords<T, R>>()
  const monthOnly = new Map<string, R[]>()
  const undated: DayRecords<T, R> = { topics: [], recalls: [] }
  const day = (date: string) => {
    let records = days.get(date)
    if (!records) days.set(date, records = { topics: [], recalls: [] })
    return records
  }
  for (const topic of topics) {
    const dates = new Set(topic.occurrences.map(({ date }) => date).filter((date): date is string => !!date && fullDate.test(date)))
    if (!dates.size) undated.topics.push(topic)
    for (const date of dates) day(date).topics.push(topic)
  }
  for (const recall of recalls) {
    if (recall.date && fullDate.test(recall.date)) day(recall.date).recalls.push(recall)
    else if (recall.date && monthDate.test(recall.date)) monthOnly.set(recall.date, [...monthOnly.get(recall.date) ?? [], recall])
    else undated.recalls.push(recall)
  }
  return { days, monthOnly, undated, recordDays: [...days.keys()].sort() }
}

export const dayCount = (records?: DayRecords<unknown, unknown>) => records ? records.topics.length + records.recalls.length : 0

const pad = (value: number) => String(value).padStart(2, '0')
export const isoDay = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`

/** A month laid out Sunday-first in whole weeks; days outside the month are null. */
export function monthCells(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const cells: (string | null)[] = Array.from({ length: first }, () => null)
  for (let day = 1; day <= length; day += 1) cells.push(isoDay(year, month, day))
  while (cells.length % 7) cells.push(null)
  return cells
}

/** Moves a YYYY-MM-DD date by whole months or years, keeping the day inside the new month. */
export function shiftDate(date: string, months: number) {
  const [year, month, day] = date.split('-').map(Number)
  const target = new Date(Date.UTC(year, month - 1 + months, 1))
  const length = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  return isoDay(target.getUTCFullYear(), target.getUTCMonth() + 1, Math.min(day, length))
}

/** The record day before or after `date` (not including it). */
export function neighborDay(recordDays: readonly string[], date: string, direction: -1 | 1) {
  return direction > 0 ? recordDays.find((day) => day > date) : [...recordDays].reverse().find((day) => day < date)
}

/** 0 (nothing) to 4 (busiest), for heat-map shading. */
export function heatLevel(count: number, max: number) {
  if (!count) return 0
  return Math.min(4, Math.max(1, Math.ceil((count / Math.max(max, 1)) * 4)))
}

export const isValidDay = (value: string | null): value is string => !!value && fullDate.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
