import type { Attempt } from '../domain/models'
import { difficultyLabels } from '../domain/question-labels'
import { applyFilter, groupRows, resultLabels, sortRows } from '../domain/review-filter'
import type { ReviewFilter, ReviewRow } from '../domain/review-filter'
import { attemptScore } from '../domain/study'
import type { ReviewEntry, ReviewEntryGroup } from '../features/study-views'
import { summarizeQuestion } from './study-bank'
import type { StudyBank } from './study-bank'

export interface RowSource { id: string; at?: number | null; reasonKey?: string; reasonLabel?: string; bookmarkedAt?: number }

function shortDate(time: number) {
  const date = new Date(time)
  return `${date.getMonth() + 1}/${date.getDate()}`
}

/** Joins review items with their questions and full attempt history into filterable rows plus display entries. */
export function buildReviewRows(bank: StudyBank, sources: readonly RowSource[], attempts: readonly Attempt[]) {
  const catalog = new Map(bank.catalog.map((entry) => [entry.question.id, entry]))
  const labels = new Map(bank.categories.map(({ id, label }) => [id, label]))
  const history = new Map<string, Attempt[]>()
  for (const attempt of attempts) history.set(attempt.questionId, [...(history.get(attempt.questionId) ?? []), attempt])
  const rows: ReviewRow[] = []
  const entries = new Map<string, ReviewEntry>()
  const mastered = new Set<string>()
  for (const source of sources) {
    const entry = catalog.get(source.id)
    if (!entry) {
      entries.set(source.id, { id: source.id, unavailableLabel: '현재 은행에서 제공하지 않는 문항' })
      continue
    }
    const { question } = entry
    const own = (history.get(question.id) ?? []).slice().sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
    const latest = own.at(-1)
    const lastTwo = own.slice(-2)
    if (lastTwo.length === 2 && lastTwo.every(({ outcome }) => outcome === 'correct')) mastered.add(question.id)
    const points = latest ? attemptScore(latest, question.revision === latest.questionRevision ? question : undefined).points : 0
    const result: ReviewRow['result'] = !latest ? 'unseen' : latest.outcome === 'correct' ? 'correct' : points > 0 ? 'partial' : 'wrong'
    const latestAt = latest ? Date.parse(latest.submittedAt) : NaN
    const at = source.at ?? (Number.isFinite(latestAt) ? latestAt : source.bookmarkedAt ?? null)
    const summary = summarizeQuestion(bank, entry)
    const categoryKey = entry.topics[0]?.categoryId ?? 'other'
    rows.push({
      id: question.id,
      categoryKey,
      categoryLabel: labels.get(categoryKey) ?? summary.category,
      need: question.clientNeed,
      difficulty: question.difficulty,
      kind: question.kind,
      at,
      result,
      misses: own.filter(({ outcome }) => outcome !== 'correct').length,
      reasonKey: source.reasonKey,
      reasonLabel: source.reasonLabel,
      text: `${summary.topic} ${summary.prompt} ${summary.category}`.toLowerCase(),
    })
    const tags: { text: string; tone?: string }[] = [{ text: difficultyLabels[question.difficulty] }]
    if (result !== 'unseen') tags.push({ text: resultLabels[result], tone: `result-${result}` })
    if (own.length > 1) tags.push({ text: `${own.length}번 풂 · ${own.filter(({ outcome }) => outcome !== 'correct').length}번 틀림` })
    if (Number.isFinite(latestAt)) tags.push({ text: `${shortDate(latestAt)} 풀이` })
    if (source.bookmarkedAt) tags.push({ text: `${shortDate(source.bookmarkedAt)} 북마크` })
    entries.set(question.id, { id: question.id, question: summary, tags })
  }
  return { rows, entries, mastered }
}

/** Filter → sort → group, then map back to display entries (unavailable entries stay at the end of an unfiltered list). */
export function viewRows(
  built: ReturnType<typeof buildReviewRows>,
  order: readonly string[],
  filter: ReviewFilter,
  now: number,
) {
  const filtered = sortRows(applyFilter(built.rows, filter, now), filter.sort)
  const toEntry = (row: ReviewRow) => built.entries.get(row.id)!
  const known = new Set(built.rows.map(({ id }) => id))
  const unavailable = order.filter((id) => !known.has(id) && built.entries.has(id)).map((id) => built.entries.get(id)!)
  const isPlain = filtered.length === built.rows.length && !filter.q
  const entries = [...filtered.map(toEntry), ...(isPlain ? unavailable : [])]
  const groups: ReviewEntryGroup[] = filter.group === 'none'
    ? []
    : groupRows(filtered, filter.group, now).map(({ key, label, rows }) => ({ key, label, entries: rows.map(toEntry) }))
  return { filtered, entries, groups }
}
