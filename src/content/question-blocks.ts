import type { PracticeQuestion } from '../domain/models'
import type { BlockKind, TextBlock } from '../domain/vocab'
import { englishTranslations } from './translations'

/** A question's English texts, each paired with its Korean original. */
export function questionBlocks(question: PracticeQuestion): TextBlock[] {
  const english = englishTranslations[question.id]
  if (!english || question.lang !== 'ko') return []
  return [
    { questionId: question.id, kind: 'stem', en: english.stem, ko: question.stem },
    ...question.options.map((option) => ({ questionId: question.id, kind: 'option' as BlockKind, optionId: option.id, en: english.options[option.id] ?? '', ko: option.text })),
    { questionId: question.id, kind: 'explanation', en: english.explanation, ko: question.explanation },
  ]
}
