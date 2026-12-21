import { describe, expect, it } from 'vitest'
import { buildStudyPath, questionProgress } from './study-path'
import type { PathQuestion } from './study-path'

const questions: PathQuestion[] = [
  ...Array.from({ length: 12 }, (_, index) => ({ id: `a1-${index}`, categoryId: 'a', difficulty: 1 as const })),
  ...Array.from({ length: 3 }, (_, index) => ({ id: `a2-${index}`, categoryId: 'a', difficulty: 2 as const })),
  ...Array.from({ length: 2 }, (_, index) => ({ id: `b1-${index}`, categoryId: 'b', difficulty: 1 as const })),
]
const right = (questionId: string, at: number) => ({ questionId, points: 1, maxPoints: 1, at })
const wrong = (questionId: string, at: number) => ({ questionId, points: 0, maxPoints: 1, at })

describe('study path', () => {
  it('tracks latest state and correct streak per question', () => {
    const progress = questionProgress([right('q', 1), right('q', 2), wrong('w', 1), right('l', 1), wrong('x', 1), right('x', 2)])
    expect(progress.get('q')).toMatchObject({ state: 'mastered', streak: 2 })
    expect(progress.get('w')).toMatchObject({ state: 'wrong', streak: 0 })
    expect(progress.get('l')?.state).toBe('learning')
    expect(progress.get('x')).toMatchObject({ state: 'learning', streak: 1 })
  })

  it('splits steps into even lessons, recommends order softly and suggests the next lesson', () => {
    const empty = buildStudyPath(questions, new Map(), ['a', 'b'])
    const a1 = empty.steps[0]
    expect(a1.lessons.map(({ questionIds }) => questionIds.length)).toEqual([6, 6])
    expect(empty.steps.map(({ status }) => status)).toEqual(['open', 'locked', 'open'])
    // Untried categories come first, then the lower level.
    expect(empty.next?.id).toBe('a:1:1')

    const passed = questionProgress(questions.filter(({ id }) => id.startsWith('a1')).map(({ id }, index) => right(id, index)))
    const path = buildStudyPath(questions, passed, ['a', 'b'])
    expect(path.steps[0].status).toBe('done')
    expect(path.steps[1].status).toBe('open')
    // b has not been tried, so it is weaker than a; level 1 still comes first.
    expect(path.next?.id).toBe('b:1:1')
    expect(path.totals).toMatchObject({ questions: 17, tried: 12, doneSteps: 1, steps: 3 })

    const started = buildStudyPath(questions, new Map([...passed, ['a2-0', { state: 'wrong' as const, score: 0, streak: 0, at: 99 }]]), ['a', 'b'])
    // A lesson already started is continued first.
    expect(started.next?.id).toBe('a:2:1')
    expect(started.steps[1]).toMatchObject({ status: 'progress', percent: 0 })
  })
})
