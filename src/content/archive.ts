import { useEffect, useState } from 'react'
import { z } from 'zod'
import { publishedConcepts } from './published-concepts'

const runSchema = z.object({ text: z.string(), bold: z.boolean().optional() })
const runList = z.array(z.array(runSchema))
const archiveSchema = z.object({
  source: z.object({ title: z.string().min(1) }),
  categories: z.array(z.object({ id: z.string().min(1), label: z.string().min(1) })).min(1),
  topics: z.array(z.object({
    id: z.string().min(1),
    categoryId: z.string(),
    title: z.string().min(1),
    englishTitle: z.string(),
    tag: z.string(),
    reference: z.object({ label: z.string().min(1), url: z.url({ protocol: /^https$/ }) }).optional(),
    summary: z.string(),
    paragraphs: runList,
    situations: runList,
    notes: runList,
    occurrences: z.array(z.object({ raw: z.string(), date: z.iso.date().nullable() })),
  })).min(1),
})

export type Archive = z.infer<typeof archiveSchema>
export type ArchiveTopic = Archive['topics'][number]
export type ArchiveRun = z.infer<typeof runSchema>

const categories = [
  { id: 'cat-med', label: '성인간호' },
  { id: 'cat-peds', label: '아동간호' },
  { id: 'cat-mat', label: '모성간호' },
  { id: 'cat-psych', label: '정신간호' },
  { id: 'cat-fund', label: '기본간호 · 안전' },
  { id: 'cat-pharm', label: '약리' },
  { id: 'cat-mgmt', label: '관리' },
  { id: 'cat-comm', label: '지역사회보건' },
]

export const publicArchive: Archive = {
  source: { title: '공개 간호 학습 개념' },
  categories,
  topics: publishedConcepts.map(({ notes, ...concept }) => ({
    ...concept,
    paragraphs: [[{ text: concept.summary, bold: true }], ...notes.map((text) => [{ text }])],
    situations: [],
    notes: [],
    occurrences: [],
  })),
}

function parseArchive(input: unknown): Archive {
  const archive = archiveSchema.parse(input)
  const categoryIds = new Set(archive.categories.map(({ id }) => id))
  const topicIds = new Set(archive.topics.map(({ id }) => id))
  if (
    categoryIds.size !== archive.categories.length ||
    topicIds.size !== archive.topics.length ||
    archive.topics.some(({ categoryId }) => !categoryIds.has(categoryId))
  ) {
    throw new Error('개념 자료의 분야 또는 카드 ID가 올바르지 않아요.')
  }
  return archive
}

interface ArchiveState {
  archive: Archive | null
  isLocal: boolean
  loading: boolean
  error?: string
}

const publicState: ArchiveState = { archive: publicArchive, isLocal: false, loading: false }

export function useArchive(preferPublic = false): ArchiveState {
  const [state, setState] = useState<ArchiveState>(
    import.meta.env.DEV ? { archive: null, isLocal: false, loading: true } : publicState,
  )
  useEffect(() => {
    if (!import.meta.env.DEV || preferPublic) return

    const controller = new AbortController()
    async function load() {
      const response = await fetch('/__nclex_local_archive.json', {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (response.status === 404) {
        setState(publicState)
        return
      }
      if (!response.ok) throw new Error('Archive unavailable')
      const archive = parseArchive(await response.json())
      if (!controller.signal.aborted) setState({ archive, isLocal: true, loading: false })
    }

    void load().catch(() => {
      if (!controller.signal.aborted) {
        setState({ ...publicState, error: '로컬 원본을 읽지 못해 공개 학습 개념을 표시해요.' })
      }
    })
    return () => { controller.abort() }
  }, [preferPublic])
  return preferPublic ? publicState : state
}
