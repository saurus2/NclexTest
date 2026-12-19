import { z } from 'zod'

export const localMasterUrl = '/__nclex_local_master.json'

export const masterFormats = {
  single: '단일 선택',
  sata: '복수 선택',
  matrix: '매트릭스',
  'case-step': '케이스 단계',
  dosage: '용량 계산',
  cloze: '빈칸 선택',
  emr: '의무기록 기반',
  ordered: '순서 배열',
  bowtie: '보타이',
  highlight: '문장 선택',
} as const

const formatSchema = z.custom<keyof typeof masterFormats>(
  (value) => typeof value === 'string' && Object.hasOwn(masterFormats, value),
)

const strings = z.array(z.string())
const index = z.int().nonnegative()
const indexes = z.array(index)
const questionSchema = z.object({
  id: z.int().positive(),
  area: z.string().min(1),
  type: formatSchema,
  difficulty: z.string(),
  stem: z.string().min(1),
  rationale: z.string(),
  tags: strings,
  case: z.string().optional(),
  step: z.string().optional(),
  options: strings.optional(),
  answer: indexes.optional(),
  rows: z.array(z.tuple([z.string(), z.string()])).optional(),
  conditionOptions: strings.optional(),
  conditionAnswer: index.optional(),
  actionOptions: strings.optional(),
  actionAnswer: indexes.optional(),
  monitorOptions: strings.optional(),
  monitorAnswer: indexes.optional(),
  statements: strings.optional(),
  blanks: z.array(z.object({ text: z.string(), options: strings, answer: index })).optional(),
  answerValue: z.number().optional(),
  unit: z.string().optional(),
})

const datasetSchema = z.array(questionSchema).min(1).refine(
  (questions) => new Set(questions.map(({ id }) => id)).size === questions.length,
)

export type MasterQuestion = z.infer<typeof questionSchema>

export function parseLocalMaster(raw: unknown): MasterQuestion[] {
  return datasetSchema.parse(raw)
}
