/**
 * The guided study path: every category split into three difficulty steps (쉬움 → 보통 → 어려움),
 * each step cut into lessons of up to ten questions. Progress comes from the learner's attempts.
 * Locks only recommend an order; nothing is ever blocked.
 */

export type QuestionState = 'new' | 'wrong' | 'learning' | 'mastered'
export interface QuestionProgress { state: QuestionState; score: number; streak: number; at: number }
export interface ScoredAttempt { questionId: string; points: number; maxPoints: number; at: number }

/** Latest score and correct-in-a-row streak per question. Mastered = right twice or more in a row. */
export function questionProgress(attempts: readonly ScoredAttempt[]): Map<string, QuestionProgress> {
  const byQuestion = new Map<string, ScoredAttempt[]>()
  for (const attempt of attempts) byQuestion.set(attempt.questionId, [...byQuestion.get(attempt.questionId) ?? [], attempt])
  const progress = new Map<string, QuestionProgress>()
  for (const [id, list] of byQuestion) {
    const sorted = [...list].sort((left, right) => left.at - right.at)
    const last = sorted[sorted.length - 1]
    const score = last.maxPoints ? last.points / last.maxPoints : 0
    let streak = 0
    for (let index = sorted.length - 1; index >= 0 && sorted[index].maxPoints > 0 && sorted[index].points === sorted[index].maxPoints; index -= 1) streak += 1
    const state: QuestionState = score < 1 ? 'wrong' : streak >= 2 ? 'mastered' : 'learning'
    progress.set(id, { state, score, streak, at: last.at })
  }
  return progress
}

export type Level = 1 | 2 | 3
export type StepStatus = 'locked' | 'open' | 'progress' | 'done'
export interface PathQuestion { id: string; categoryId: string; difficulty: Level }

export interface PathLesson {
  id: string
  categoryId: string
  level: Level
  /** 1-based lesson number inside its step. */
  number: number
  questionIds: string[]
  tried: number
  percent: number
  status: StepStatus
  mastered: boolean
}
export interface PathStep {
  categoryId: string
  level: Level
  lessons: PathLesson[]
  total: number
  tried: number
  percent: number
  status: StepStatus
  mastered: boolean
}
export interface StudyPath {
  steps: PathStep[]
  /** The single lesson the guide suggests next, if any is left. */
  next?: PathLesson
  totals: { questions: number; tried: number; percent: number; doneSteps: number; progressSteps: number; steps: number }
}

export const lessonSize = 10
/** A step is passed when every question was tried and the latest scores average this much. */
export const passPercent = 70
/** A step is mastered when this share of its questions were right twice in a row. */
export const masteredShare = 0.8

const levels: Level[] = [1, 2, 3]

function measure(ids: readonly string[], progress: Map<string, QuestionProgress>) {
  const tried = ids.filter((id) => progress.has(id))
  const score = tried.reduce((sum, id) => sum + (progress.get(id)?.score ?? 0), 0)
  return {
    tried: tried.length,
    percent: tried.length ? Math.round(score / tried.length * 100) : 0,
    mastered: ids.length > 0 && ids.filter((id) => progress.get(id)?.state === 'mastered').length >= ids.length * masteredShare,
  }
}

function statusOf(total: number, tried: number, percent: number, unlocked: boolean): StepStatus {
  if (total && tried === total && percent >= passPercent) return 'done'
  if (tried > 0) return 'progress'
  return unlocked ? 'open' : 'locked'
}

/** Splits n questions into near-equal lessons of at most `lessonSize` (54 → 10,9,9,9,9,8 rather than 10×5+4). */
function chunk<T>(items: readonly T[]): T[][] {
  const count = Math.max(1, Math.ceil(items.length / lessonSize))
  const size = Math.ceil(items.length / count)
  return Array.from({ length: count }, (_, index) => items.slice(index * size, index * size + size)).filter((part) => part.length)
}

export function buildStudyPath(questions: readonly PathQuestion[], progress: Map<string, QuestionProgress>, categoryOrder: readonly string[]): StudyPath {
  const steps: PathStep[] = []
  for (const categoryId of categoryOrder) {
    let previousDone = true
    for (const level of levels) {
      const ids = questions.filter((question) => question.categoryId === categoryId && question.difficulty === level).map(({ id }) => id)
      if (!ids.length) continue
      const unlocked = previousDone
      const stepMeasure = measure(ids, progress)
      const status = statusOf(ids.length, stepMeasure.tried, stepMeasure.percent, unlocked)
      // Once a step is started, all its lessons count as open.
      const lessons = chunk(ids).map((lessonIds, index): PathLesson => {
        const lesson = measure(lessonIds, progress)
        return {
          id: `${categoryId}:${level}:${index + 1}`, categoryId, level, number: index + 1, questionIds: lessonIds,
          ...lesson, status: statusOf(lessonIds.length, lesson.tried, lesson.percent, unlocked || stepMeasure.tried > 0),
        }
      })
      steps.push({ categoryId, level, lessons, total: ids.length, ...stepMeasure, status })
      previousDone = status === 'done'
    }
  }
  const totalIds = questions.map(({ id }) => id)
  const all = measure(totalIds, progress)
  return {
    steps,
    next: pickNext(steps, progress, questions),
    totals: {
      questions: totalIds.length, tried: all.tried, percent: all.percent, steps: steps.length,
      doneSteps: steps.filter(({ status }) => status === 'done').length,
      progressSteps: steps.filter(({ status }) => status === 'progress').length,
    },
  }
}

/** Lowest-level lesson already started; otherwise the first open lesson in the weakest (or least tried) category. */
function pickNext(steps: readonly PathStep[], progress: Map<string, QuestionProgress>, questions: readonly PathQuestion[]): PathLesson | undefined {
  const unfinished = (lesson: PathLesson) => lesson.status !== 'done'
  const started = steps.flatMap(({ lessons }) => lessons).filter((lesson) => lesson.status === 'progress')
    .sort((left, right) => left.level - right.level)
  if (started.length) return started[0]
  const categoryScore = (categoryId: string) => {
    const ids = questions.filter((question) => question.categoryId === categoryId).map(({ id }) => id)
    const { tried, percent } = measure(ids, progress)
    return tried ? percent : -1
  }
  const open = steps.filter(({ status }) => status === 'open' || status === 'progress')
    .sort((left, right) => left.level - right.level || categoryScore(left.categoryId) - categoryScore(right.categoryId))
  for (const step of open) {
    const lesson = step.lessons.find(unfinished)
    if (lesson) return lesson
  }
  return steps.flatMap(({ lessons }) => lessons).find(unfinished)
}
