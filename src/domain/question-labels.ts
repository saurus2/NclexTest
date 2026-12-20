import type { ClientNeed, QuestionDifficulty, QuestionOrigin } from './models'

export const originLabels: Record<QuestionOrigin, string> = {
  generated: '생성',
  web: '웹 검색',
  recalled: '기출',
}

export const originDescriptions: Record<QuestionOrigin, string> = {
  generated: '특정 웹 페이지 없이 간호 지식으로 직접 만든 문항',
  web: '웹에서 찾은 공개 자료를 근거로 새로 쓴 문항(출처 링크 있음)',
  recalled: '받은 파일 속 기출 복기 문항(이 기기에서만 표시)',
}

export const difficultyLabels: Record<QuestionDifficulty, string> = {
  1: '쉬움',
  2: '보통',
  3: '어려움',
}

export const difficultyDescriptions: Record<QuestionDifficulty, string> = {
  1: '한 가지 사실이나 정상 수치를 기억하면 풀 수 있어요.',
  2: '지식을 환자 상황에 적용해야 해요.',
  3: '여러 단서를 분석하거나 우선순위를 판단해야 해요.',
}

export const difficulties: readonly QuestionDifficulty[] = [1, 2, 3]
export const origins: readonly QuestionOrigin[] = ['generated', 'web', 'recalled']

export function parseDifficulty(value: string | null | undefined): QuestionDifficulty | undefined {
  return value === '1' || value === '2' || value === '3' ? (Number(value) as QuestionDifficulty) : undefined
}

export function parseOrigin(value: string | null | undefined): QuestionOrigin | undefined {
  return value === 'generated' || value === 'web' || value === 'recalled' ? value : undefined
}

/**
 * NCSBN 2026 NCLEX-RN test plan Client Needs, with the midpoint of each published percentage range
 * (the 2026 plan keeps the 2023 ranges). Used to weight mock exams.
 */
export const clientNeeds: readonly { id: ClientNeed; label: string; english: string; weight: number }[] = [
  { id: 'management', label: '간호 관리', english: 'Management of Care', weight: 18 },
  { id: 'safety', label: '안전·감염 관리', english: 'Safety and Infection Prevention and Control', weight: 13 },
  { id: 'health-promotion', label: '건강 증진·유지', english: 'Health Promotion and Maintenance', weight: 9 },
  { id: 'psychosocial', label: '심리사회적 통합', english: 'Psychosocial Integrity', weight: 9 },
  { id: 'basic-care', label: '기본 간호·안위', english: 'Basic Care and Comfort', weight: 9 },
  { id: 'pharmacological', label: '약물·비경구 요법', english: 'Pharmacological and Parenteral Therapies', weight: 16 },
  { id: 'risk-reduction', label: '위험 감소', english: 'Reduction of Risk Potential', weight: 12 },
  { id: 'physiological-adaptation', label: '생리적 적응', english: 'Physiological Adaptation', weight: 14 },
]

export const clientNeedLabels = Object.fromEntries(clientNeeds.map(({ id, label }) => [id, label])) as Record<ClientNeed, string>

export function parseClientNeed(value: string | null | undefined): ClientNeed | undefined {
  return clientNeeds.find(({ id }) => id === value)?.id
}
