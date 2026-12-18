import { useEffect, useState } from 'react'
import { z } from 'zod'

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

const examples = [
  ['demo-assessment', '건강 사정', 'Health Assessment', '관찰한 내용을 구체적으로 기록합니다.'],
  ['demo-family', '가족 중심 돌봄', 'Family-Centered Care', '환자와 가족이 이해한 내용을 확인합니다.'],
  ['demo-maternity', '산전 교육', 'Prenatal Education', '교육에서 다룬 주제와 남은 질문을 정리합니다.'],
  ['demo-communication', '치료적 의사소통', 'Therapeutic Communication', '상대의 말을 듣고 이해한 내용을 확인합니다.'],
  ['demo-safety', '안전 확인', 'Safety Check', '절차마다 확인할 항목을 구분해 기억합니다.'],
  ['demo-medication', '약물 정보', 'Medication Information', '약물 이름과 학습에 참고한 근거를 함께 정리합니다.'],
  ['demo-handoff', '인계 의사소통', 'Handoff Communication', '이미 확인한 사실과 추가로 확인할 내용을 구분합니다.'],
  ['demo-community', '지역사회 자원', 'Community Resources', '지원 자원의 대상과 이용 경로를 정리합니다.'],
] as const

const publicArchive: Archive = {
  source: { title: '합성 개념 예시' },
  categories,
  topics: examples.map(([id, title, englishTitle, summary], index) => ({
    id, categoryId: categories[index].id, title, englishTitle, summary, tag: '합성 예시',
    paragraphs: [[{ text: summary, bold: true }]],
    situations: index === 0 ? [[{ text: '자료의 상황 메모가 표시되는 예시입니다.' }]] : [],
    notes: [],
    occurrences: index === 0
      ? [{ raw: '예시 기록 2026-06-12', date: '2026-06-12' }]
      : index === 1 ? [{ raw: '날짜 미확인 예시', date: null }] : [],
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

const demoState: ArchiveState = { archive: publicArchive, isLocal: false, loading: false }

export function useArchive(): ArchiveState {
  const [state, setState] = useState<ArchiveState>(
    import.meta.env.DEV ? { archive: null, isLocal: false, loading: true } : demoState,
  )
  useEffect(() => {
    if (!import.meta.env.DEV) return

    const controller = new AbortController()
    async function load() {
      const response = await fetch('/__nclex_local_archive.json', {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (response.status === 404) {
        setState(demoState)
        return
      }
      if (!response.ok) throw new Error('Archive unavailable')
      const archive = parseArchive(await response.json())
      if (!controller.signal.aborted) setState({ archive, isLocal: true, loading: false })
    }

    void load().catch(() => {
      if (!controller.signal.aborted) {
        setState({ ...demoState, error: '로컬 원본을 읽지 못해 연습용 개념을 표시해요.' })
      }
    })
    return () => { controller.abort() }
  }, [])
  return state
}
