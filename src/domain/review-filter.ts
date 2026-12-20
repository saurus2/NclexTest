import type { ClientNeed, QuestionDifficulty } from './models'
import { clientNeedLabels, clientNeeds, difficultyLabels } from './question-labels'

/** One question in a review list (오늘 복습 or 오답·북마크) with everything the filters can use. */
export interface ReviewRow {
  id: string
  categoryKey: string
  categoryLabel: string
  need: ClientNeed
  difficulty: QuestionDifficulty
  kind: 'single_select' | 'multiple_select'
  /** Last answered (or bookmarked, if never answered), ms. */
  at: number | null
  result: 'correct' | 'partial' | 'wrong' | 'unseen'
  /** Attempts that were not fully correct, over all time. */
  misses: number
  reasonKey?: string
  reasonLabel?: string
  /** Lower-cased text the search box matches. */
  text: string
}

export type ReviewSort = 'default' | 'recent' | 'oldest' | 'missed' | 'hardest' | 'easiest'
export type ReviewGroup = 'none' | 'category' | 'need' | 'date' | 'level' | 'reason' | 'result'
export type ReviewPeriod = 'all' | 'today' | '7' | '30' | 'older'

export interface ReviewFilter {
  q: string
  cat: string[]
  need: string[]
  level: string[]
  kind: string[]
  result: string[]
  period: ReviewPeriod
  sort: ReviewSort
  group: ReviewGroup
}

export const emptyFilter: ReviewFilter = { q: '', cat: [], need: [], level: [], kind: [], result: [], period: 'all', sort: 'default', group: 'none' }

export const resultLabels: Record<ReviewRow['result'], string> = { wrong: '오답', partial: '부분 정답', correct: '정답', unseen: '안 푼 문항' }
export const kindLabels: Record<ReviewRow['kind'], string> = { single_select: '단일 선택', multiple_select: '복수 선택' }
export const periodLabels: Record<ReviewPeriod, string> = { all: '전체 기간', today: '오늘', 7: '최근 7일', 30: '최근 30일', older: '30일보다 전' }
export const sortLabels: Record<ReviewSort, string> = { default: '기본 순서', recent: '최근 푼 순', oldest: '오래된 순', missed: '많이 틀린 순', hardest: '어려운 순', easiest: '쉬운 순' }
export const groupLabels: Record<ReviewGroup, string> = { none: '묶지 않기', category: '분야', need: '출제 영역', date: '날짜', level: '난이도', reason: '이유', result: '결과' }

const day = 86_400_000
const listKeys = ['cat', 'need', 'level', 'kind', 'result'] as const

export function parseFilter(params: URLSearchParams): ReviewFilter {
  const list = (key: string) => (params.get(key) ?? '').split(',').filter(Boolean)
  const pick = <T extends string>(value: string | null, allowed: Record<T, string>, fallback: T) =>
    value && value in allowed ? value as T : fallback
  return {
    q: params.get('q') ?? '',
    cat: list('cat'), need: list('need'), level: list('level'), kind: list('kind'), result: list('result'),
    period: pick(params.get('period'), periodLabels, 'all'),
    sort: pick(params.get('sort'), sortLabels, 'default'),
    group: pick(params.get('group'), groupLabels, 'none'),
  }
}

/** Writes the filter into the URL params, keeping other params (like tab) as they are. */
export function writeFilter(params: URLSearchParams, filter: ReviewFilter) {
  const next = new URLSearchParams(params)
  for (const key of ['q', ...listKeys, 'period', 'sort', 'group']) next.delete(key)
  if (filter.q) next.set('q', filter.q)
  for (const key of listKeys) if (filter[key].length) next.set(key, filter[key].join(','))
  if (filter.period !== 'all') next.set('period', filter.period)
  if (filter.sort !== 'default') next.set('sort', filter.sort)
  if (filter.group !== 'none') next.set('group', filter.group)
  return next
}

export function activeCount(filter: ReviewFilter) {
  return listKeys.reduce((sum, key) => sum + filter[key].length, 0) + (filter.period !== 'all' ? 1 : 0) + (filter.q ? 1 : 0)
}

function startOfDay(time: number) {
  const date = new Date(time)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function inPeriod(at: number | null, period: ReviewPeriod, now: number) {
  if (period === 'all') return true
  if (at === null) return false
  if (period === 'today') return at >= startOfDay(now)
  if (period === 'older') return at < now - 30 * day
  return at >= now - Number(period) * day
}

/** Rows that pass every dimension except `skip`, so chip counts show what picking that chip would give. */
export function applyFilter(rows: readonly ReviewRow[], filter: ReviewFilter, now: number, skip?: typeof listKeys[number]) {
  const q = filter.q.trim().toLowerCase()
  const test = (key: typeof listKeys[number], value: string) => key === skip || !filter[key].length || filter[key].includes(value)
  return rows.filter((row) => (!q || row.text.includes(q))
    && test('cat', row.categoryKey) && test('need', row.need) && test('level', String(row.difficulty))
    && test('kind', row.kind) && test('result', row.result) && inPeriod(row.at, filter.period, now))
}

export function sortRows(rows: readonly ReviewRow[], sort: ReviewSort) {
  const list = [...rows]
  const time = (row: ReviewRow) => row.at ?? -Infinity
  if (sort === 'recent') list.sort((a, b) => time(b) - time(a))
  if (sort === 'oldest') list.sort((a, b) => time(a) - time(b))
  if (sort === 'missed') list.sort((a, b) => b.misses - a.misses || time(b) - time(a))
  if (sort === 'hardest') list.sort((a, b) => b.difficulty - a.difficulty)
  if (sort === 'easiest') list.sort((a, b) => a.difficulty - b.difficulty)
  return list
}

function dateGroup(at: number | null, now: number): { key: string; label: string } {
  if (at === null) return { key: '9', label: '날짜 없음' }
  const today = startOfDay(now)
  if (at >= today) return { key: '0', label: '오늘' }
  if (at >= today - day) return { key: '1', label: '어제' }
  if (at >= today - 7 * day) return { key: '2', label: '이번 주 (최근 7일)' }
  if (at >= today - 30 * day) return { key: '3', label: '최근 30일' }
  const date = new Date(at)
  return { key: `4-${9999 - date.getFullYear()}-${String(12 - date.getMonth()).padStart(2, '0')}`, label: `${date.getFullYear()}년 ${date.getMonth() + 1}월` }
}

export interface RowGroup { key: string; label: string; rows: ReviewRow[] }

export function groupRows(rows: readonly ReviewRow[], group: ReviewGroup, now: number): RowGroup[] {
  if (group === 'none') return [{ key: 'all', label: '', rows: [...rows] }]
  const of = (row: ReviewRow): { key: string; label: string } => {
    switch (group) {
      case 'category': return { key: row.categoryKey, label: row.categoryLabel }
      case 'need': return { key: String(clientNeeds.findIndex(({ id }) => id === row.need)), label: clientNeedLabels[row.need] }
      case 'level': return { key: String(row.difficulty), label: difficultyLabels[row.difficulty] }
      case 'result': return { key: String(['wrong', 'partial', 'correct', 'unseen'].indexOf(row.result)), label: resultLabels[row.result] }
      case 'reason': return { key: row.reasonKey ?? 'z', label: row.reasonLabel ?? '기타' }
      default: return dateGroup(row.at, now)
    }
  }
  const groups = new Map<string, RowGroup>()
  for (const row of rows) {
    const { key, label } = of(row)
    const found = groups.get(key) ?? { key, label, rows: [] }
    found.rows.push(row)
    groups.set(key, found)
  }
  const list = [...groups.values()]
  return group === 'category' ? list.sort((a, b) => b.rows.length - a.rows.length) : list.sort((a, b) => a.key.localeCompare(b.key))
}

export function countBy(rows: readonly ReviewRow[], key: typeof listKeys[number]) {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const value = key === 'cat' ? row.categoryKey : key === 'level' ? String(row.difficulty) : row[key]
    counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  return counts
}
