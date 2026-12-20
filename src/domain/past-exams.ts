export interface DatedTopic {
  id: string
  title: string
  englishTitle: string
  categoryId: string
  summary: string
  occurrences: readonly { raw: string; date: string | null }[]
}

export interface ExamDateGroup<T> { date: string | null; topics: T[] }
export interface ExamMonthGroup<T> { month: string | null; dates: ExamDateGroup<T>[]; topicCount: number }

/** Recalled topics by exam date (newest first), grouped by month; undated topics come last. */
export function groupByExamDate<T extends DatedTopic>(topics: readonly T[]): ExamMonthGroup<T>[] {
  const byDate = new Map<string | null, T[]>()
  for (const topic of topics) {
    const dates = new Set(topic.occurrences.length ? topic.occurrences.map(({ date }) => date) : [null])
    for (const date of dates) {
      const list = byDate.get(date) ?? []
      if (!list.includes(topic)) list.push(topic)
      byDate.set(date, list)
    }
  }
  const dates = [...byDate].sort(([left], [right]) => {
    if (left === right) return 0
    if (left === null) return 1
    if (right === null) return -1
    return right.localeCompare(left)
  })
  const months = new Map<string | null, ExamDateGroup<T>[]>()
  for (const [date, list] of dates) {
    const month = date ? date.slice(0, 7) : null
    months.set(month, [...(months.get(month) ?? []), { date, topics: [...list].sort((a, b) => a.title.localeCompare(b.title, 'ko')) }])
  }
  return [...months].map(([month, groups]) => ({
    month,
    dates: groups,
    topicCount: groups.reduce((count, group) => count + group.topics.length, 0),
  }))
}

export function monthLabel(month: string | null) {
  if (!month) return '날짜 미확인'
  const [year, value] = month.split('-')
  return `${year}년 ${Number(value)}월`
}
