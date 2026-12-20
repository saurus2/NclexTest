import type { QuestionDifficulty, QuestionOrigin } from './models'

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
