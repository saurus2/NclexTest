export interface Topic {
  id: string
  categoryId: string
  title: { ko: string; en: string }
  tags: string[]
}

export interface QuestionOption {
  id: string
  text: string
}

/** How a question came to exist: written by us without a specific page, written from a cited web page, or recalled from received exam files (local only). */
export type QuestionOrigin = 'generated' | 'web' | 'recalled'
/** 1 easy (recall), 2 medium (application), 3 hard (analysis / prioritization). */
export type QuestionDifficulty = 1 | 2 | 3
/** NCSBN NCLEX-RN test plan Client Needs (sub)category the question mainly tests. */
export type ClientNeed =
  | 'management'
  | 'safety'
  | 'health-promotion'
  | 'psychosocial'
  | 'basic-care'
  | 'pharmacological'
  | 'risk-reduction'
  | 'physiological-adaptation'

interface QuestionDetails {
  id: string
  revision: number
  topicIds: string[]
  lang: 'ko' | 'en'
  origin: QuestionOrigin
  difficulty: QuestionDifficulty
  clientNeed: ClientNeed
  stem: string
  options: QuestionOption[]
  explanation: string
}

export type PracticeQuestion = QuestionDetails &
  (
    | { kind: 'single_select'; correctOptionId: string }
    | { kind: 'multiple_select'; correctOptionIds: string[] }
  )

export interface SessionItem {
  id: string
  questionId: string
  questionRevision: number
  optionOrder: string[]
  draftOptionIds: string[]
  state: 'pending' | 'graded' | 'skipped' | 'unavailable'
  /** Marked for another look in a review-mode mock exam. */
  flagged?: boolean
}

export type MockFormat = 'mini' | 'standard' | 'full'

export interface MockSettings {
  format: MockFormat
  durationMinutes: number
  startedAt: string
  /** Review mode allows flagging, moving between items and checking answers before one final submit. */
  review?: boolean
}

export interface StudySession {
  /** Practice sessions leave this out; mock exams hide feedback and run on a timer. */
  mode?: 'mock'
  mock?: MockSettings
  id: string
  version: number
  bankVersion: string
  status: 'active' | 'completed' | 'abandoned'
  currentItemId: string
  items: SessionItem[]
  createdAt: string
  endedAt?: string
}

export interface Attempt {
  sessionId: string
  itemId: string
  questionId: string
  questionRevision: number
  selectedOptionIds: string[]
  outcome: 'correct' | 'incorrect'
  submittedAt: string
  /** 1: exact match only. 2: also stores +/− partial points for multiple select. */
  scoringRuleVersion: 1 | 2
  points?: number
  maxPoints?: number
}

export interface Bookmark {
  questionId: string
  createdAt: string
}
