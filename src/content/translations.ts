import { z } from 'zod'
import type { PracticeQuestion } from '../domain/models'
import englishInput from './translations-en.json'

export type QuestionLanguage = 'ko' | 'en'

const text = z.string().trim().min(1)
const translationSchema = z.record(text, z.object({
  stem: text,
  options: z.record(text, text),
  explanation: text,
}))

export type QuestionTranslations = z.infer<typeof translationSchema>

export const englishTranslations: QuestionTranslations = translationSchema.parse(englishInput)

/** Throws when a translation names an unknown question or a different set of option ids. */
export function checkTranslations(translations: QuestionTranslations, questions: readonly PracticeQuestion[]) {
  const byId = new Map(questions.map((question) => [question.id, question]))
  for (const [id, translation] of Object.entries(translations)) {
    const question = byId.get(id)
    if (!question) throw new Error(`번역 ${id}에 해당하는 문항이 없습니다.`)
    const expected = question.options.map((option) => option.id).sort().join(',')
    const actual = Object.keys(translation.options).sort().join(',')
    if (expected !== actual) throw new Error(`번역 ${id}의 보기 ID가 원문과 다릅니다.`)
  }
}

export function hasTranslation(questionId: string, language: QuestionLanguage) {
  return language === 'en' && questionId in englishTranslations
}

/** The question in the chosen language; questions without a translation stay as written. */
export function localizeQuestion(question: PracticeQuestion, language: QuestionLanguage): PracticeQuestion {
  if (language !== 'en' || question.lang === 'en') return question
  const translation = englishTranslations[question.id]
  if (!translation) return question
  return {
    ...question,
    lang: 'en',
    stem: translation.stem,
    explanation: translation.explanation,
    options: question.options.map((option) => ({ ...option, text: translation.options[option.id] ?? option.text })),
  }
}
