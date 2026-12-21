import { expect, test } from 'vitest'
import { conceptState, countStates, questionsByTopic } from './concept-progress'
import type { QuestionProgress } from './study-path'

const at = 1
const p = (state: QuestionProgress['state']): QuestionProgress => ({ state, score: state === 'wrong' ? 0 : 1, streak: state === 'mastered' ? 2 : 1, at })

test('concept state follows reading and linked question results', () => {
  const progress = new Map([['a', p('wrong')], ['b', p('mastered')], ['c', p('learning')]])
  expect(conceptState(['a', 'b'], progress, true)).toBe('wrong')
  expect(conceptState(['b'], progress, false)).toBe('mastered')
  expect(conceptState(['b', 'z'], progress, false)).toBe('learning')
  expect(conceptState(['c'], progress, true)).toBe('mastered')
  expect(conceptState(['z'], progress, true)).toBe('mastered')
  expect(conceptState([], progress, true)).toBe('mastered')
  expect(conceptState(['z'], progress, false)).toBe('unseen')
  expect(countStates(['wrong', 'wrong', 'unseen'])).toEqual({ mastered: 0, learning: 0, wrong: 2, unseen: 1 })
  expect(questionsByTopic([{ id: 'q1', topicIds: ['t1', 't2'] }, { id: 'q2', topicIds: ['t1'] }]).get('t1')).toEqual(['q1', 'q2'])
})
