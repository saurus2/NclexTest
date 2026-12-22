import { useState } from 'react'
import { questionBlocks } from '../../content/question-blocks'
import type { PracticeQuestion } from '../../domain/models'
import type { PartOfSpeech, WordExample } from '../../domain/vocab'
import { removeWord, saveWord, useVocab } from '../../storage/vocab'

export interface WordToSave { lemma: string; ko: string; med?: string; pos?: PartOfSpeech; example?: WordExample }

/** Saves a dictionary word with one example sentence and its Korean original. */
export function saveListedWord(word: WordToSave, questions: readonly PracticeQuestion[]) {
  const { example } = word
  const question = example && questions.find(({ id }) => id === example.questionId)
  const block = question && questionBlocks(question).find(({ kind, optionId }) => kind === example.kind && optionId === example.optionId)
  saveWord({ lemma: word.lemma, surface: example?.surface ?? word.lemma, meaningKo: word.ko, med: word.med, pos: word.pos },
    block && example ? { questionId: block.questionId, kind: block.kind, en: example.en, ko: block.ko } : undefined)
}

export function SaveWordButton({ word, questions }: { word: WordToSave; questions: readonly PracticeQuestion[] }) {
  const saved = !!useVocab()[word.lemma]
  const [failed, setFailed] = useState(false)
  return (
    <>
      <button
        type="button"
        className={`vw-save vw-save-small${saved ? ' on' : ''}`}
        aria-pressed={saved}
        aria-label={`${word.lemma} 단어장에 저장`}
        onClick={() => {
          try {
            if (saved) removeWord(word.lemma)
            else saveListedWord(word, questions)
            setFailed(false)
          } catch {
            setFailed(true)
          }
        }}
      >{saved ? '★ 저장됨' : '☆ 저장'}</button>
      {failed && <span className="vw-toast" role="alert">브라우저가 저장을 막았어요</span>}
    </>
  )
}
