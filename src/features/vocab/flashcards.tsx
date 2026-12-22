import { useEffect, useRef, useState } from 'react'
import { sameSpelling } from '../../domain/vocab'
import { reviewWord, useVocab } from '../../storage/vocab'
import type { SavedWord } from '../../storage/vocab'
import { speak, useEnglishVoice } from './speech'
import { highlight } from './word-help'

export type CardMode = 'en' | 'ko' | 'spell'
export const cardModes: Record<CardMode, string> = { en: '영어 보고 뜻', ko: '뜻 보고 영어', spell: '듣고 쓰기' }
export const maxCards = 20

/** Flashcards over the saved words: read the word, recall it from Korean, or write it down by ear. */
export function Flashcards({ words, mode, onDone }: { words: SavedWord[]; mode: CardMode; onDone: () => void }) {
  const [deck] = useState(() => words.slice(0, maxCards).map(({ lemma }) => lemma))
  const book = useVocab()
  const voice = useEnglishVoice()
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState(false)
  const [spelling, setSpelling] = useState('')
  const [tally, setTally] = useState({ known: 0, unsure: 0 })
  const heading = useRef<HTMLHeadingElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const lemma = deck[index]
  const word = lemma ? book[lemma] : undefined

  useEffect(() => { (input.current ?? heading.current)?.focus() }, [index, shown])
  useEffect(() => { if (mode === 'spell' && lemma) speak(lemma) }, [mode, lemma])

  function answer(known: boolean) {
    reviewWord(lemma, known)
    setTally((value) => known ? { ...value, known: value.known + 1 } : { ...value, unsure: value.unsure + 1 })
    setShown(false)
    setSpelling('')
    setIndex((value) => value + 1)
  }
  useEffect(() => {
    if (!word) return
    const onKey = (event: KeyboardEvent) => {
      // Keys typed into a field or pressed on a button keep their normal meaning.
      const target = event.target as HTMLElement
      if (target.closest('input, textarea, select')) return
      if (event.key === ' ' && !shown && !target.closest('button')) { event.preventDefault(); setShown(true) }
      else if (shown && event.key === '1') answer(false)
      else if (shown && event.key === '2') answer(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!word) {
    return (
      <section className="vb-card ui-card" aria-label="단어 카드">
        <h2 ref={heading} tabIndex={-1}>오늘 단어 공부 끝! 💗</h2>
        <p>알아요 {tally.known} · 헷갈려요 {tally.unsure}</p>
        <button type="button" className="study-button" onClick={onDone}>공부 마치기</button>
      </section>
    )
  }

  const context = word.contexts[0]
  const correct = sameSpelling(spelling, word.lemma)
  const sound = voice && <button type="button" className="vw-icon" aria-label="발음 듣기" onClick={() => speak(word.lemma)}>🔊</button>
  const english = <h2 ref={heading} tabIndex={-1} lang="en" className="vb-card-word">{word.lemma}</h2>
  const sentence = context && <p className="vb-card-context" lang="en">{highlight(context.en, word.surface)}</p>
  const note = word.med && <p className="vw-med"><span aria-hidden="true">💊 </span>{word.med}</p>
  const memo = word.memo && <p className="vb-card-memo"><span aria-hidden="true">📝 </span>{word.memo}</p>
  return (
    <section className="vb-card ui-card" aria-label="단어 카드">
      <progress aria-label="단어 카드 진행" value={index} max={deck.length} />
      <p className="vb-card-count">{index + 1} / {deck.length}</p>
      {!shown && mode === 'en' && (
        <>
          {english}{sound}{sentence}
          <button type="button" className="study-button" onClick={() => setShown(true)}>뜻 보기</button>
        </>
      )}
      {!shown && mode === 'ko' && (
        <>
          <h2 ref={heading} tabIndex={-1} className="vb-card-word vb-card-korean">{word.meaningKo}</h2>
          {note}
          <button type="button" className="study-button" onClick={() => setShown(true)}>영어 보기</button>
        </>
      )}
      {!shown && mode === 'spell' && (
        <form className="vb-spell" onSubmit={(event) => { event.preventDefault(); if (spelling.trim()) setShown(true) }}>
          {sound || <p className="vb-note">이 브라우저에는 영어 음성이 없어요. 뜻을 보고 써 보세요.</p>}
          <p className="vb-card-meaning">{word.meaningKo}</p>
          <label>영어로 쓰기
            <input ref={input} lang="en" value={spelling} onChange={(event) => setSpelling(event.target.value)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          </label>
          <div className="study-actions">
            <button type="button" className="study-button study-button-secondary" onClick={() => { setSpelling(''); setShown(true) }}>모르겠어요</button>
            <button type="submit" className="study-button" disabled={!spelling.trim()}>확인</button>
          </div>
        </form>
      )}
      {shown && (
        <>
          {english}{sound}
          {mode === 'spell' && <p className={`vb-spell-result${correct ? ' correct' : ''}`} role="status">{correct ? '맞았어요! 💗' : spelling ? <>쓴 답: <span lang="en">{spelling}</span></> : '이렇게 써요.'}</p>}
          {sentence}
          <p className="vb-card-meaning">{word.meaningKo}</p>
          {note}{memo}
          {context && <p className="vw-ko">{context.ko}</p>}
          <div className="study-actions">
            <button type="button" className="study-button study-button-secondary" onClick={() => answer(false)}>헷갈려요</button>
            <button type="button" className="study-button" onClick={() => answer(true)}>알아요</button>
          </div>
        </>
      )}
      <button type="button" className="vw-link" onClick={onDone}>공부 마치기</button>
    </section>
  )
}
