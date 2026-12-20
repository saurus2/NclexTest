import type { Attempt, PracticeQuestion, SessionItem, StudySession } from './models'

export const maxSessionQuestions = 20

export function createStudySession(
  bankVersion: string,
  questions: readonly PracticeQuestion[],
  id = crypto.randomUUID(),
  createdAt = new Date().toISOString(),
): StudySession {
  const items = questions.map<SessionItem>((question) => ({
    id: question.id,
    questionId: question.id,
    questionRevision: question.revision,
    optionOrder: question.options.map(({ id }) => id),
    draftOptionIds: [],
    state: 'pending',
  }))
  const first = items[0]
  if (!first || new Set(items.map((item) => item.id)).size !== items.length) {
    throw new Error('세션에는 서로 다른 문항이 한 개 이상 필요합니다.')
  }

  return {
    id,
    version: 0,
    bankVersion,
    status: 'active',
    currentItemId: first.id,
    items,
    createdAt,
  }
}

export function correctOptionIds(question: PracticeQuestion): readonly string[] {
  return question.kind === 'single_select'
    ? [question.correctOptionId]
    : question.correctOptionIds
}

export interface SelectionScore {
  points: number
  maxPoints: number
  hits: number
  misses: number
}

/**
 * NCLEX-style +/− scoring: each correct option chosen is +1, each wrong option chosen is −1,
 * with a floor of 0. Single select is 1 or 0.
 */
export function scoreSelection(question: PracticeQuestion, selectedIds: readonly string[]): SelectionScore {
  const correct = new Set(correctOptionIds(question))
  const selected = new Set(selectedIds)
  const hits = [...selected].filter((id) => correct.has(id)).length
  const misses = selected.size - hits
  if (question.kind === 'single_select') {
    const points = hits === 1 && misses === 0 ? 1 : 0
    return { points, maxPoints: 1, hits, misses }
  }
  return { points: Math.max(0, hits - misses), maxPoints: correct.size, hits, misses }
}

/** Points for a saved attempt, recomputing older exact-match records when the question is known. */
export function attemptScore(attempt: Attempt, question?: PracticeQuestion): { points: number; maxPoints: number } {
  if (attempt.points !== undefined && attempt.maxPoints !== undefined) {
    return { points: attempt.points, maxPoints: attempt.maxPoints }
  }
  if (question && question.id === attempt.questionId && question.revision === attempt.questionRevision) {
    const { points, maxPoints } = scoreSelection(question, attempt.selectedOptionIds)
    return { points, maxPoints }
  }
  return { points: attempt.outcome === 'correct' ? 1 : 0, maxPoints: 1 }
}

function replaceItem(session: StudySession, item: SessionItem): StudySession {
  return { ...session, items: session.items.map((entry) => (entry.id === item.id ? item : entry)) }
}

function assertPendingItem(session: StudySession, item: SessionItem) {
  const currentItem = session.items.find((entry) => entry.id === session.currentItemId)
  if (session.status !== 'active' || currentItem?.id !== item.id || currentItem.state !== 'pending') {
    throw new Error('현재 답할 수 있는 문항이 아닙니다.')
  }
}

export function updateDraft(
  session: StudySession,
  item: SessionItem,
  selectedOptionIds: string[],
): StudySession {
  assertPendingItem(session, item)
  if (
    new Set(selectedOptionIds).size !== selectedOptionIds.length ||
    selectedOptionIds.some((id) => !item.optionOrder.includes(id))
  ) {
    throw new Error('선택한 보기를 확인해 주세요.')
  }

  return replaceItem(session, { ...item, draftOptionIds: selectedOptionIds })
}

export function gradeCurrentItem(
  session: StudySession,
  item: SessionItem,
  question: PracticeQuestion,
  submittedAt = new Date().toISOString(),
): { session: StudySession; attempt: Attempt } {
  assertPendingItem(session, item)
  if (question.id !== item.questionId || question.revision !== item.questionRevision) {
    throw new Error('문항 버전이 변경되었습니다.')
  }

  const selected = new Set(item.draftOptionIds)
  if (
    selected.size === 0 ||
    (question.kind === 'single_select' && selected.size !== 1) ||
    [...selected].some((id) => !question.options.some((option) => option.id === id))
  ) {
    throw new Error('답을 선택해 주세요.')
  }

  const { points, maxPoints } = scoreSelection(question, [...selected])
  const isCorrect = points === maxPoints

  return {
    session: replaceItem(session, { ...item, state: 'graded' }),
    attempt: {
      sessionId: session.id,
      itemId: item.id,
      questionId: question.id,
      questionRevision: question.revision,
      selectedOptionIds: [...selected],
      outcome: isCorrect ? 'correct' : 'incorrect',
      submittedAt,
      scoringRuleVersion: 2,
      points,
      maxPoints,
    },
  }
}

function moveToNextPending(session: StudySession, endedAt: string): StudySession {
  const index = session.items.findIndex((item) => item.id === session.currentItemId)
  const next = session.items.slice(index + 1).find((item) => item.state === 'pending')
  return next
    ? { ...session, currentItemId: next.id }
    : { ...session, status: 'completed', endedAt }
}

export function advanceStudySession(
  session: StudySession,
  endedAt = new Date().toISOString(),
): StudySession {
  const current = session.items.find((item) => item.id === session.currentItemId)
  if (session.status !== 'active' || current?.state !== 'graded') {
    throw new Error('답을 제출한 후 다음으로 이동해 주세요.')
  }
  return moveToNextPending(session, endedAt)
}

export function skipCurrentItem(
  session: StudySession,
  item: SessionItem,
  endedAt = new Date().toISOString(),
): StudySession {
  assertPendingItem(session, item)
  const skipped = replaceItem(session, { ...item, state: 'skipped', draftOptionIds: [] })
  return moveToNextPending(skipped, endedAt)
}

export function excludeChangedItems(
  session: StudySession,
  questions: readonly PracticeQuestion[],
  endedAt = new Date().toISOString(),
): StudySession {
  if (session.status !== 'active') return session

  const revisions = new Map(questions.map(({ id, revision }) => [id, revision]))
  const items = session.items.map<SessionItem>((item) =>
    item.state === 'pending' && revisions.get(item.questionId) !== item.questionRevision
      ? { ...item, state: 'unavailable', draftOptionIds: [] }
      : item,
  )
  if (items.every((item, index) => item === session.items[index])) return session

  const updated = { ...session, items }
  const current = items.find((item) => item.id === session.currentItemId)
  return current?.state === 'unavailable' ? moveToNextPending(updated, endedAt) : updated
}
