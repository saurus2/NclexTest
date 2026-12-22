import { useEffect, useState } from 'react'
import { drugGroups } from '../../content/drug-groups'
import type { PracticeQuestion } from '../../domain/models'
import { pickExample } from '../../domain/vocab'
import { useVocab } from '../../storage/vocab'
import { SaveWordButton, saveListedWord } from './save-word'
import type { WordToSave } from './save-word'
import { useWordHelp } from './word-help'
import { commonWordList } from './word-of-day'

const addSize = 10

function WordRow({ word, detail, questions }: { word: WordToSave; detail?: string; questions: readonly PracticeQuestion[] }) {
  return (
    <li className="vb-row">
      <div>
        <p><strong lang="en">{word.lemma}</strong> <span className="vb-meaning">{word.ko}</span></p>
        {(word.med || detail) && <p className="vb-row-note">{[word.med, detail].filter(Boolean).join(' · ')}</p>}
      </div>
      <SaveWordButton word={word} questions={questions} />
    </li>
  )
}

/** The 100 medical words that appear in the most questions, to learn before meeting them. */
export function CommonWords({ questions }: { questions: readonly PracticeQuestion[] }) {
  const book = useVocab()
  const [status, setStatus] = useState('')
  const left = commonWordList.filter(({ lemma }) => !book[lemma])
  const next = left.slice(0, addSize)
  return (
    <section aria-labelledby="vb-common-heading">
      <h2 id="vb-common-heading">자주 나오는 단어 100</h2>
      <p className="vb-note">문제은행에서 여러 문제에 나오는 의학 단어 순서예요. {100 - left.length}개를 담았어요.</p>
      {next.length > 0 && (
        <button type="button" className="study-button" onClick={() => {
          try {
            for (const word of next) saveListedWord(word, questions)
            setStatus(`${next.length}개를 단어장에 담았어요`)
          } catch {
            setStatus('브라우저가 저장을 막았어요')
          }
        }}>다음 {next.length}개 한 번에 담기</button>
      )}
      <p className="vw-toast" role="status">{status}</p>
      <ol className="vb-rows" aria-label="자주 나오는 단어">
        {commonWordList.map((word) => <WordRow key={word.lemma} word={word} detail={`${word.questions}문제`} questions={questions} />)}
      </ol>
    </section>
  )
}

/** Drug names by class, with the one point to remember for each class. */
export function DrugWords({ questions }: { questions: readonly PracticeQuestion[] }) {
  const help = useWordHelp()
  const requestExamples = help?.requestExamples
  useEffect(() => { requestExamples?.() }, [requestExamples])
  const glossary = help?.glossary
  const occurrences = help?.occurrences
  return (
    <section aria-labelledby="vb-drugs-heading">
      <h2 id="vb-drugs-heading">약물 단어 묶음</h2>
      <p className="vb-note">같은 계열끼리 모아 외우면 덜 헷갈려요.</p>
      {!glossary || !occurrences ? <p role="status">사전을 불러오는 중이에요.</p> : drugGroups.map((group) => (
        <details key={group.id} className="vb-group">
          <summary><strong>{group.label}</strong> <span>{group.words.length}개 · {group.hint}</span></summary>
          <ul className="vb-rows" aria-label={group.label}>
            {group.words.map((lemma) => {
              const word: WordToSave = { lemma, ...glossary.entries[lemma], example: pickExample(occurrences.get(lemma) ?? [], lemma, glossary) }
              return <WordRow key={lemma} word={word} questions={questions} />
            })}
          </ul>
        </details>
      ))}
    </section>
  )
}
