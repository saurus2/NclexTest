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

interface QuestionDetails {
  id: string
  revision: number
  topicIds: string[]
  lang: 'ko' | 'en'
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
}

export interface StudySession {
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
