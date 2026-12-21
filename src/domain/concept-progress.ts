/**
 * How far each concept card has come, from two signals: the learner's own "다 읽었어요" mark and
 * their latest results on the questions linked to the concept.
 */
import type { QuestionProgress } from './study-path'

export type ConceptState = 'mastered' | 'learning' | 'wrong' | 'unseen'
export const conceptStateLabels: Record<ConceptState, string> = { mastered: '익힘', learning: '익히는 중', wrong: '다시 볼 개념', unseen: '아직 안 봄' }
export const conceptStateOrder: ConceptState[] = ['mastered', 'learning', 'wrong', 'unseen']

/**
 * wrong: a linked question's latest answer was not fully right.
 * mastered: marked read with nothing wrong, or every linked question right twice in a row.
 * learning: read or tried, but not yet either of the above.
 */
export function conceptState(questionIds: readonly string[], progress: ReadonlyMap<string, QuestionProgress>, read: boolean): ConceptState {
  const tried = questionIds.flatMap((id) => { const value = progress.get(id); return value ? [value] : [] })
  if (tried.some(({ state }) => state === 'wrong')) return 'wrong'
  if (questionIds.length > 0 && tried.length === questionIds.length && tried.every(({ state }) => state === 'mastered')) return 'mastered'
  if (read) return 'mastered'
  return tried.length > 0 ? 'learning' : 'unseen'
}

/** Question ids per topic id, over every topic a question names. */
export function questionsByTopic(questions: readonly { id: string; topicIds: readonly string[] }[]) {
  const map = new Map<string, string[]>()
  for (const { id, topicIds } of questions) for (const topic of topicIds) map.set(topic, [...map.get(topic) ?? [], id])
  return map
}

export function countStates(states: Iterable<ConceptState>) {
  const counts: Record<ConceptState, number> = { mastered: 0, learning: 0, wrong: 0, unseen: 0 }
  for (const state of states) counts[state] += 1
  return counts
}
