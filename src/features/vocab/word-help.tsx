import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import type { PracticeQuestion } from '../../domain/models'
import { exampleSentence, indexOccurrences, resolveLemma, sentenceAt, tokenize } from '../../domain/vocab'
import type { BlockKind, Glossary, TextBlock } from '../../domain/vocab'
import { englishTranslations } from '../../content/translations'
import { removeWord, saveWord, useVocab } from '../../storage/vocab'
import '../../styles/vocab.css'

const posLabels: Record<string, string> = {
  n: '명사', v: '동사', adj: '형용사', adv: '부사', prep: '전치사', conj: '접속사', pron: '대명사', det: '한정사', num: '수사', abbr: '약어', phrase: '구', name: '고유명사',
}

interface OpenWord { surface: string; lemma?: string; block?: TextBlock; start?: number; anchor?: HTMLElement | null }
interface WordHelp {
  glossary?: Glossary
  lookup: (surface: string) => string | undefined
  open: (word: OpenWord) => void
  /** Ask for the glossary to load (called by any English help on screen). */
  request: () => void
  blocksFor: (questionId: string) => TextBlock[]
}

const Context = createContext<WordHelp | null>(null)

/** Loads the glossary only once English help is first used, so Korean-only study pays nothing. */
function useGlossary(wanted: boolean) {
  const [glossary, setGlossary] = useState<Glossary>()
  useEffect(() => {
    if (!wanted || glossary) return
    let alive = true
    void import('../../content/glossary-en.json').then((module) => { if (alive) setGlossary(module.default as Glossary) })
    return () => { alive = false }
  }, [wanted, glossary])
  return glossary
}

export function questionBlocks(question: PracticeQuestion): TextBlock[] {
  const english = englishTranslations[question.id]
  if (!english || question.lang !== 'ko') return []
  return [
    { questionId: question.id, kind: 'stem', en: english.stem, ko: question.stem },
    ...question.options.map((option) => ({ questionId: question.id, kind: 'option' as BlockKind, optionId: option.id, en: english.options[option.id] ?? '', ko: option.text })),
    { questionId: question.id, kind: 'explanation', en: english.explanation, ko: question.explanation },
  ]
}

export function WordHelpProvider({ questions, children }: { questions: readonly PracticeQuestion[]; children: ReactNode }) {
  const [wanted, setWanted] = useState(false)
  const glossary = useGlossary(wanted)
  const [current, setCurrent] = useState<OpenWord>()
  const byId = useMemo(() => new Map(questions.map((question) => [question.id, question])), [questions])
  const blocksFor = useCallback((id: string) => { const question = byId.get(id); return question ? questionBlocks(question) : [] }, [byId])
  const occurrences = useMemo(() => glossary ? indexOccurrences(questions.flatMap(questionBlocks), glossary) : undefined, [glossary, questions])
  const lookup = useCallback((surface: string) => glossary ? resolveLemma(surface, glossary) : undefined, [glossary])
  const value = useMemo<WordHelp>(() => ({
    glossary,
    lookup,
    blocksFor,
    open: (word) => { setWanted(true); setCurrent(word) },
    request: () => setWanted(true),
  }), [glossary, lookup, blocksFor])
  return (
    <Context.Provider value={value}>
      {children}
      {current && <WordCard word={current} glossary={glossary} occurrences={occurrences} onClose={() => {
        const anchor = current.anchor
        setCurrent(undefined)
        anchor?.focus({ preventScroll: true })
      }} />}
    </Context.Provider>
  )
}

export function useWordHelp() {
  return useContext(Context)
}

/** English text whose words open the word card. `capture` stops the tap from reaching a surrounding label (answer options). */
export function TappableText({ text, block, capture = false, className }: { text: string; block: TextBlock; capture?: boolean; className?: string }) {
  const help = useWordHelp()
  const saved = useVocab()
  const tokens = useMemo(() => tokenize(text), [text])
  useEffect(() => { help?.request() }, [help])
  if (!help) return <span className={className} lang="en">{text}</span>
  const onClick = (event: MouseEvent<HTMLSpanElement>) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-w]')
    if (!target) return
    if (capture) { event.preventDefault(); event.stopPropagation() }
    const selection = window.getSelection()
    if (selection && !selection.isCollapsed && selection.toString().trim().length > 1) return
    help.open({ surface: target.dataset.w ?? '', start: Number(target.dataset.i), block, anchor: target })
  }
  return (
    <span className={`vw-text${capture ? ' vw-capture' : ''}${className ? ` ${className}` : ''}`} lang="en" data-word-help onClick={onClick}>
      {tokens.map((token, index) => {
        if (!token.word) return token.text
        const lemma = help.lookup(token.word)
        const isSaved = !!lemma && !!saved[lemma]
        return <span key={index} data-w={token.word} data-i={token.start} tabIndex={-1} className={`vw${lemma ? ' vw-known' : ''}${isSaved ? ' vw-saved' : ''}`}>{token.text}</span>
      })}
    </span>
  )
}

function speak(text: string) {
  const synth = window.speechSynthesis
  if (!synth) return
  synth.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-US'
  utterance.rate = 0.9
  synth.speak(utterance)
}

function useEnglishVoice() {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
    if (!synth) return
    const check = () => setOk(synth.getVoices().some(({ lang }) => lang.toLowerCase().startsWith('en')))
    check()
    synth.addEventListener?.('voiceschanged', check)
    return () => synth.removeEventListener?.('voiceschanged', check)
  }, [])
  return ok
}

/** Grammar words that crowd the question word list; they still open a card when tapped. */
const plainPos = new Set(['det', 'prep', 'conj', 'pron', 'phrase'])
const plainWords = new Set(['be', 'is', 'are', 'was', 'were', 'been', 'being', 'am', 'has', 'had', 'did', 'does', 'done', 'how', 'when', 'what', 'where', 'why', 'who', 'which', 'get', 'have', 'do', 'can', 'will', 'would', 'should', 'could', 'may', 'might', 'must', 'shall', 'not', 'also', 'so', 'then', 'there', 'here', 'very', 'too', 'just', 'only', 'now', 'again', 'yes', 'no', 'more', 'most', 'up', 'down', 'out', 'off'])
const displayWord = (lemma: string, surface: string, glossary?: Glossary) => glossary?.entries[lemma]?.pos === 'abbr' ? surface : lemma

const blockLabel = (block: TextBlock) => block.kind === 'stem' ? '질문' : block.kind === 'option' ? '보기' : '해설'

function WordCard({ word, glossary, occurrences, onClose }: {
  word: OpenWord
  glossary?: Glossary
  occurrences?: Map<string, TextBlock[]>
  onClose: () => void
}) {
  const book = useVocab()
  const voice = useEnglishVoice()
  const heading = useRef<HTMLHeadingElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const [showKorean, setShowKorean] = useState(false)
  const [more, setMore] = useState(false)
  const [toast, setToast] = useState('')
  const [place, setPlace] = useState<{ top: number; left: number }>()
  const lemma = word.lemma ?? (glossary ? resolveLemma(word.surface, glossary) : undefined)
  const entry = lemma ? glossary?.entries[lemma] : undefined
  const sentence = word.block && word.start !== undefined ? sentenceAt(word.block.en, word.start) : undefined
  const all = lemma ? occurrences?.get(lemma) ?? [] : []
  const examples = all.filter((block) => block.questionId !== word.block?.questionId || block.kind !== word.block?.kind)
  const questionCount = new Set(all.map(({ questionId }) => questionId)).size
  const saved = !!lemma && !!book[lemma]

  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [word])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (card.current?.contains(target) || word.anchor?.contains(target)) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown) }
  }, [onClose, word.anchor])
  useLayoutEffect(() => {
    // Wide screens: a popover under the word. Narrow or touch: CSS turns the card into a bottom sheet.
    const anchor = word.anchor
    if (!anchor || window.matchMedia('(max-width: 639px), (pointer: coarse)').matches) { setPlace(undefined); return }
    const rect = anchor.getBoundingClientRect()
    const width = Math.min(352, window.innerWidth - 24)
    const left = Math.max(12, Math.min(rect.left + window.scrollX, window.scrollX + window.innerWidth - width - 12))
    setPlace({ top: rect.bottom + window.scrollY + 8, left })
  }, [word])

  function toggleSave() {
    if (!lemma || !entry) return
    try {
      if (saved) { removeWord(lemma); setToast('단어장에서 뺐어요') }
      else {
        saveWord({ lemma, surface: word.surface, meaningKo: entry.ko, pos: entry.pos, med: entry.med },
          word.block && sentence ? { questionId: word.block.questionId, kind: word.block.kind, en: sentence, ko: word.block.ko } : undefined)
        setToast('단어장에 저장했어요')
      }
    } catch {
      setToast('브라우저가 저장을 막았어요')
    }
  }

  const title = lemma ? displayWord(lemma, word.surface, glossary) : word.surface.toLowerCase()
  return (
    <div
      ref={card}
      className={`vw-card${place ? ' vw-card-pop' : ' vw-card-sheet'}`}
      style={place ? { top: place.top, left: place.left } : undefined}
      role="dialog"
      aria-label={`${title} 뜻`}
    >
      <div className="vw-card-head">
        <h2 id="vw-card-title" ref={heading} tabIndex={-1} lang="en">{title}</h2>
        {entry && <span className="vw-pos">{posLabels[entry.pos] ?? entry.pos}</span>}
        {voice && <button type="button" className="vw-icon" aria-label="발음 듣기" onClick={() => speak(title)}>🔊</button>}
        <button type="button" className="vw-icon vw-close" aria-label="닫기" onClick={onClose}>✕</button>
      </div>
      {lemma && word.surface.toLowerCase() !== lemma && title === lemma && <p className="vw-form" lang="en">{word.surface} → {lemma}</p>}
      {entry ? <p className="vw-meaning">{entry.ko}</p> : <p className="vw-meaning vw-missing">사전에 없는 단어예요. 문장 뜻을 참고해 보세요.</p>}
      {entry?.med && <p className="vw-med"><span aria-hidden="true">💊 </span>{entry.med}</p>}
      {sentence && word.block && (
        <div className="vw-section">
          <p className="vw-label">이 문장에서 · {blockLabel(word.block)}</p>
          <p className="vw-sentence" lang="en">{highlight(sentence, word.surface)}</p>
          <button type="button" className="vw-link" aria-expanded={showKorean} onClick={() => setShowKorean((value) => !value)}>
            {showKorean ? '문장 뜻 접기' : '이 문장 뜻 보기'}
          </button>
          {showKorean && <p className="vw-ko">{word.block.ko}</p>}
        </div>
      )}
      {lemma && glossary && examples.length > 0 && (
        <div className="vw-section">
          <p className="vw-label">다른 문제 예문 · 이 단어는 {questionCount}문제에 나와요</p>
          <ul className="vw-examples">
            {examples.slice(0, more ? 6 : 2).map((block) => (
              <li key={`${block.questionId}-${block.kind}-${block.optionId ?? ''}`}>
                <p lang="en">{highlight(exampleSentence(block, lemma, glossary), lemma)}</p>
                <details><summary>한국어</summary><p>{block.ko}</p></details>
              </li>
            ))}
          </ul>
          {examples.length > 2 && <button type="button" className="vw-link" onClick={() => setMore((value) => !value)}>{more ? '예문 접기' : '예문 더 보기'}</button>}
        </div>
      )}
      {entry && lemma && (
        <button type="button" className={`vw-save${saved ? ' on' : ''}`} aria-pressed={saved} onClick={toggleSave}>
          {saved ? '★ 단어장에 저장됨' : '☆ 단어장에 저장'}
        </button>
      )}
      <p className="vw-toast" role="status">{toast}</p>
    </div>
  )
}

function highlight(sentence: string, word: string) {
  const parts = tokenize(sentence)
  const target = word.toLowerCase()
  return parts.map((token, index) => token.word && (token.word.toLowerCase() === target || token.word.toLowerCase().startsWith(target)) ? <mark key={index}>{token.text}</mark> : token.text)
}

/** The tools above an English question: Korean side by side, word mode for options, and the word list. */
export function WordTools({ questionId, korean, onKorean, wordMode, onWordMode, graded }: {
  questionId: string
  korean: boolean
  onKorean: (value: boolean) => void
  wordMode: boolean
  onWordMode: (value: boolean) => void
  graded: boolean
}) {
  const help = useWordHelp()
  const [listOpen, setListOpen] = useState(false)
  useEffect(() => { help?.request() }, [help])
  if (!help) return null
  return (
    <div className="vw-tools" data-word-help>
      <button type="button" aria-pressed={korean} onClick={() => onKorean(!korean)}>한국어 함께 보기</button>
      {!graded && <button type="button" aria-pressed={wordMode} onClick={() => onWordMode(!wordMode)}>단어 찾기</button>}
      <button type="button" onClick={() => setListOpen(true)}>이 문제 단어 보기</button>
      {wordMode && !graded && <p className="vw-mode-note" role="status">단어 찾기 중 · 답을 고르려면 끄세요</p>}
      {listOpen && <QuestionWords questionId={questionId} graded={graded} onClose={() => setListOpen(false)} />}
    </div>
  )
}

function QuestionWords({ questionId, graded, onClose }: { questionId: string; graded: boolean; onClose: () => void }) {
  const help = useWordHelp()
  const book = useVocab()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  if (!help) return null
  const glossary = help.glossary
  const blocks = help.blocksFor(questionId).filter(({ kind }) => graded || kind !== 'explanation')
  const words = new Map<string, { surface: string; block: TextBlock; start: number }>()
  if (glossary) {
    for (const block of blocks) for (const token of tokenize(block.en)) {
      const lemma = token.word && resolveLemma(token.word, glossary)
      const entry = lemma ? glossary.entries[lemma] : undefined
      if (lemma && token.word && entry && !words.has(lemma) && lemma.length > 1 && !plainPos.has(entry.pos) && !plainWords.has(lemma)) words.set(lemma, { surface: token.word, block, start: token.start })
    }
  }
  const list = [...words].sort(([left], [right]) => {
    const medical = (lemma: string) => glossary?.entries[lemma]?.med ? 0 : 1
    return medical(left) - medical(right) || left.localeCompare(right)
  })
  return (
    <div className="vw-list" role="dialog" aria-labelledby="vw-list-title">
      <div className="vw-card-head">
        <h2 id="vw-list-title" ref={heading} tabIndex={-1}>이 문제 단어</h2>
        <button type="button" className="vw-icon vw-close" aria-label="닫기" onClick={onClose}>✕</button>
      </div>
      {!glossary ? <p role="status">사전을 불러오는 중이에요.</p> : (
        <ul>
          {list.map(([lemma, { surface, block, start }]) => (
            <li key={lemma}>
              <button type="button" aria-label={`${displayWord(lemma, surface, glossary)} 뜻 보기`} onClick={() => help.open({ surface, lemma, block, start })}>
                <strong lang="en">{displayWord(lemma, surface, glossary)}</strong>
                <span>{glossary.entries[lemma]?.ko}</span>
                {book[lemma] && <span className="vw-star" aria-label="저장됨">★</span>}
                {glossary.entries[lemma]?.med && <span aria-hidden="true">💊</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
