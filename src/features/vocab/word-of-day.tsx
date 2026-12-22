import { useState } from 'react'
import { Link } from 'react-router'
import commonWords from '../../content/common-words.json'
import type { PracticeQuestion } from '../../domain/models'
import { wordOfTheDay } from '../../domain/vocab'
import type { CommonWord } from '../../domain/vocab'
import { useVocab } from '../../storage/vocab'
import { SaveWordButton } from './save-word'
import { speak, useEnglishVoice } from './speech'
import '../../styles/vocab.css'

export const commonWordList = commonWords as CommonWord[]

/** One medical word a day on the home page, from the words that appear in the most questions. */
export function WordOfTheDay({ questions }: { questions: readonly PracticeQuestion[] }) {
  const book = useVocab()
  const voice = useEnglishVoice()
  const [today] = useState(() => new Date())
  const word = wordOfTheDay(commonWordList, (lemma) => book[lemma]?.savedAt, today)
  if (!word) return null
  return (
    <section className="vb-today" aria-labelledby="vb-today-heading">
      <h2 id="vb-today-heading">오늘의 단어</h2>
      <p className="vb-today-word">
        <strong lang="en">{word.lemma}</strong> <span>{word.ko}</span>
        {voice && <button type="button" className="vw-icon" aria-label={`${word.lemma} 발음 듣기`} onClick={() => speak(word.lemma)}>🔊</button>}
      </p>
      <p className="vb-today-note">{word.med} · {word.questions}문제에 나와요</p>
      <div className="vb-today-actions">
        <SaveWordButton word={word} questions={questions} />
        <Link className="vw-link" to="/words?mode=common">자주 나오는 단어 100개 보기</Link>
      </div>
    </section>
  )
}
