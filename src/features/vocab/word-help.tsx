import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { questionBlocks } from '../../content/question-blocks'
import type { PracticeQuestion } from '../../domain/models'
import { exampleOf, indexOccurrences, koreanTerms, phraseAt, resolveLemma, sentenceAt, termsIn, tokenize } from '../../domain/vocab'
import type { Glossary, TextBlock } from '../../domain/vocab'
import { removeWord, saveWord, useVocab } from '../../storage/vocab'
import { speak, useEnglishVoice } from './speech'
import '../../styles/vocab.css'

const posLabels: Record<string, string> = {
  n: '명사', v: '동사', adj: '형용사', adv: '부사', prep: '전치사', conj: '접속사', pron: '대명사', det: '한정사', num: '수사', abbr: '약어', phrase: '구', name: '고유명사',
}

interface OpenWord {
  surface: string
  /** Set to show exactly this entry; otherwise the phrase around the tapped word comes first. */
  lemma?: string
  block?: TextBlock
  start?: number
  /** The word on the page: the card opens under it on wide screens. */
  anchor?: HTMLElement | null
  /** Where focus goes when the card closes, if not to the anchor. */
  returnTo?: HTMLElement | null
}
interface Selected { text: string; block: TextBlock; top: number; left: number; onUse?: () => void }
interface WordHelp {
  glossary?: Glossary
  lookup: (surface: string) => string | undefined
  open: (word: OpenWord) => void
  cardOpen: boolean
  /** Ask for the glossary to load (called by any English help on screen). */
  request: () => void
  blocksFor: (questionId: string) => TextBlock[]
  /** Every word → its places in the questions; undefined until `requestExamples` has loaded it. */
  occurrences?: Map<string, TextBlock[]>
  requestExamples: () => void
}

const Context = createContext<WordHelp | null>(null)
/** English texts on screen, so a dragged selection can find its Korean original. */
const textBlocks = new WeakMap<Element, { block: TextBlock; onUse?: () => void }>()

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

/** Two or more words dragged inside one English text. */
function useDraggedText() {
  const [selected, setSelected] = useState<Selected>()
  useEffect(() => {
    let timer = 0
    const read = () => {
      const selection = window.getSelection()
      const text = selection?.toString().replace(/\s+/g, ' ').trim() ?? ''
      const inside = (node: Node | null | undefined) => (node instanceof Element ? node : node?.parentElement)?.closest('.vw-text')
      const start = inside(selection?.anchorNode)
      const source = start && start === inside(selection?.focusNode) ? textBlocks.get(start) : undefined
      if (!selection || selection.isCollapsed || !source || !text.includes(' ')) { setSelected(undefined); return }
      const rect = selection.getRangeAt(0).getBoundingClientRect()
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - 172)) + window.scrollX
      setSelected({ text, ...source, top: rect.bottom + window.scrollY + 12, left })
    }
    const onChange = () => { window.clearTimeout(timer); timer = window.setTimeout(read, 200) }
    document.addEventListener('selectionchange', onChange)
    return () => { window.clearTimeout(timer); document.removeEventListener('selectionchange', onChange) }
  }, [])
  return selected
}

export function WordHelpProvider({ questions, children }: { questions: readonly PracticeQuestion[]; children: ReactNode }) {
  const [wanted, setWanted] = useState(false)
  const glossary = useGlossary(wanted)
  const [current, setCurrent] = useState<OpenWord>()
  const [part, setPart] = useState<Selected>()
  const dragged = useDraggedText()
  const byId = useMemo(() => new Map(questions.map((question) => [question.id, question])), [questions])
  const blocksFor = useCallback((id: string) => { const question = byId.get(id); return question ? questionBlocks(question) : [] }, [byId])
  // Reading every question takes a moment, so it waits until a card needs the examples.
  const needsExamples = !!current
  const [examplesWanted, setExamplesWanted] = useState(false)
  if (needsExamples && !examplesWanted) setExamplesWanted(true)
  const occurrences = useMemo(() => glossary && examplesWanted ? indexOccurrences(questions.flatMap(questionBlocks), glossary) : undefined, [glossary, questions, examplesWanted])
  const lookup = useCallback((surface: string) => glossary ? resolveLemma(surface, glossary) : undefined, [glossary])
  const open = useCallback((word: OpenWord) => { setWanted(true); setPart(undefined); setCurrent(word) }, [])
  const request = useCallback(() => setWanted(true), [])
  const requestExamples = useCallback(() => { setWanted(true); setExamplesWanted(true) }, [])
  const cardOpen = !!current
  const value = useMemo<WordHelp>(() => ({ glossary, lookup, blocksFor, open, cardOpen, request, occurrences, requestExamples }), [glossary, lookup, blocksFor, open, cardOpen, request, occurrences, requestExamples])
  const closeWord = useCallback(() => {
    setCurrent(undefined)
    const target = current?.returnTo ?? current?.anchor
    target?.focus({ preventScroll: true })
  }, [current])
  const closePart = useCallback(() => setPart(undefined), [])
  return (
    <Context.Provider value={value}>
      {children}
      {dragged && !part && !current && (
        <button
          type="button"
          className="vw-chip"
          style={{ top: dragged.top, left: dragged.left }}
          // Keep the selection while the button is pressed.
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => { dragged.onUse?.(); setWanted(true); setPart(dragged) }}
        >선택한 부분 뜻</button>
      )}
      {part && <SelectionCard part={part} glossary={glossary} onClose={closePart} />}
      {current && <WordCard key={`${current.lemma ?? ''}|${current.surface}|${current.start ?? ''}`} word={current} glossary={glossary} occurrences={occurrences} onOpen={open} onClose={closeWord} />}
    </Context.Provider>
  )
}

export function useWordHelp() {
  return useContext(Context)
}

/** English text whose words open the word card. `capture` stops the tap from reaching a surrounding label (answer options). */
export function TappableText({ text, block, capture = false, className, onUse }: { text: string; block: TextBlock; capture?: boolean; className?: string; onUse?: () => void }) {
  const help = useWordHelp()
  const saved = useVocab()
  const element = useRef<HTMLSpanElement>(null)
  const tokens = useMemo(() => tokenize(text), [text])
  const hasSavedPhrase = useMemo(() => Object.keys(saved).some((lemma) => lemma.includes(' ')), [saved])
  const request = help?.request
  useEffect(() => { request?.() }, [request])
  useEffect(() => { if (element.current) textBlocks.set(element.current, { block, onUse }) })
  if (!help) return <span className={className} lang="en">{text}</span>
  const { glossary } = help
  const onClick = (event: MouseEvent<HTMLSpanElement>) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-w]')
    if (!target) return
    if (capture) { event.preventDefault(); event.stopPropagation() }
    const selection = window.getSelection()
    if (selection && !selection.isCollapsed && selection.toString().trim().length > 1) return
    onUse?.()
    help.open({ surface: target.dataset.w ?? '', start: Number(target.dataset.i), block, anchor: target })
  }
  return (
    <span ref={element} className={`vw-text${capture ? ' vw-capture' : ''}${className ? ` ${className}` : ''}`} lang="en" data-word-help onClick={onClick}>
      {tokens.map((token, index) => {
        if (!token.word) return token.text
        const lemma = help.lookup(token.word)
        const phrase = hasSavedPhrase && glossary ? phraseAt(text, token.start, glossary) : undefined
        const isSaved = (!!lemma && !!saved[lemma]) || (!!phrase && !!saved[phrase.lemma])
        return <span key={index} data-w={token.word} data-i={token.start} tabIndex={-1} className={`vw${lemma ? ' vw-known' : ''}${isSaved ? ' vw-saved' : ''}`}>{token.text}</span>
      })}
    </span>
  )
}

/** Grammar words that crowd the question word list; they still open a card when tapped. */
const plainPos = new Set(['det', 'prep', 'conj', 'pron', 'phrase'])
const plainWords = new Set(['be', 'is', 'are', 'was', 'were', 'been', 'being', 'am', 'has', 'had', 'did', 'does', 'done', 'how', 'when', 'what', 'where', 'why', 'who', 'which', 'get', 'have', 'do', 'can', 'will', 'would', 'should', 'could', 'may', 'might', 'must', 'shall', 'not', 'also', 'so', 'then', 'there', 'here', 'very', 'too', 'just', 'only', 'now', 'again', 'yes', 'no', 'more', 'most', 'up', 'down', 'out', 'off'])
const isPhrase = (lemma: string) => lemma.includes(' ')
function worthListing(lemma: string, glossary: Glossary) {
  return isPhrase(lemma) || (lemma.length > 1 && !plainPos.has(glossary.entries[lemma].pos) && !plainWords.has(lemma))
}
const displayWord = (lemma: string, surface: string, glossary?: Glossary) => glossary?.entries[lemma]?.pos === 'abbr' ? surface : lemma

const blockLabel = (block: TextBlock) => block.kind === 'stem' ? '질문' : block.kind === 'option' ? '보기' : '해설'

/** The shared card: a popover near `at` on wide screens, a bottom sheet on narrow or touch screens. Closes on Escape or an outside press. */
function CardFrame({ title, name, lang, badge, at, keepOpenFor, sound, onClose, children }: {
  title: string
  name: string
  lang?: string
  badge?: string
  at?: () => { top: number; left: number } | undefined
  keepOpenFor?: HTMLElement | null
  sound: string
  onClose: () => void
  children: ReactNode
}) {
  const voice = useEnglishVoice()
  const heading = useRef<HTMLHeadingElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ top: number; left: number }>()
  const locate = useRef(at)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (card.current?.contains(target) || keepOpenFor?.contains(target)) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown) }
  }, [onClose, keepOpenFor])
  useLayoutEffect(() => {
    if (window.matchMedia('(max-width: 639px), (pointer: coarse)').matches) {
      // The sheet covers the lower part of the screen: bring the tapped word above it.
      const hidden = (keepOpenFor?.getBoundingClientRect().bottom ?? 0) + 16 - (card.current?.getBoundingClientRect().top ?? 0)
      if (hidden > 0) window.scrollBy({ top: hidden })
      return
    }
    const point = locate.current?.()
    if (!point) return
    const width = Math.min(352, window.innerWidth - 24)
    setPlace({ top: point.top, left: Math.max(12, Math.min(point.left, window.scrollX + window.innerWidth - width - 12)) })
  }, [keepOpenFor])
  return (
    <div
      ref={card}
      className={`vw-card${place ? ' vw-card-pop' : ' vw-card-sheet'}`}
      style={place ? { top: place.top, left: place.left } : undefined}
      role="dialog"
      aria-label={name}
    >
      <div className="vw-card-head">
        <h2 ref={heading} tabIndex={-1} lang={lang}>{title}</h2>
        {badge && <span className="vw-pos">{badge}</span>}
        {voice && <button type="button" className="vw-icon" aria-label="발음 듣기" onClick={() => speak(sound)}>🔊</button>}
        <button type="button" className="vw-icon vw-close" aria-label="닫기" onClick={onClose}>✕</button>
      </div>
      {children}
    </div>
  )
}

function WordCard({ word, glossary, occurrences, onOpen, onClose }: {
  word: OpenWord
  glossary?: Glossary
  occurrences?: Map<string, TextBlock[]>
  onOpen: (word: OpenWord) => void
  onClose: () => void
}) {
  const book = useVocab()
  const [showKorean, setShowKorean] = useState(false)
  const [more, setMore] = useState(false)
  const [toast, setToast] = useState('')
  const { block, start, anchor } = word
  const phrase = glossary && block && start !== undefined ? phraseAt(block.en, start, glossary) : undefined
  // A medical phrase means more than its words, so it comes first; its words are one tap away.
  const lemma = word.lemma ?? phrase?.lemma ?? (glossary ? resolveLemma(word.surface, glossary) : undefined)
  const surface = phrase && phrase.lemma === lemma && block ? block.en.slice(phrase.start, phrase.end) : word.surface
  const entry = lemma ? glossary?.entries[lemma] : undefined
  const sentence = block && start !== undefined ? sentenceAt(block.en, start) : undefined
  const all = lemma ? occurrences?.get(lemma) ?? [] : []
  const examples = all.filter((item) => item.questionId !== block?.questionId || item.kind !== block?.kind)
  const questionCount = new Set(all.map(({ questionId }) => questionId)).size
  const saved = !!lemma && !!book[lemma]
  const title = lemma ? displayWord(lemma, surface, glossary) : surface.toLowerCase()
  const parts = lemma && isPhrase(lemma) && glossary ? termsIn(surface, glossary).filter((term) => !isPhrase(term.lemma) && worthListing(term.lemma, glossary)) : []

  function toggleSave() {
    if (!lemma || !entry) return
    try {
      if (saved) { removeWord(lemma); setToast('단어장에서 뺐어요') }
      else {
        saveWord({ lemma, surface, meaningKo: entry.ko, pos: entry.pos, med: entry.med },
          block && sentence ? { questionId: block.questionId, kind: block.kind, en: sentence, ko: block.ko } : undefined)
        setToast('단어장에 저장했어요')
      }
    } catch {
      setToast('브라우저가 저장을 막았어요')
    }
  }

  return (
    <CardFrame
      title={title}
      name={`${title} 뜻`}
      lang="en"
      badge={entry && (posLabels[entry.pos] ?? entry.pos)}
      sound={title}
      keepOpenFor={anchor}
      at={() => {
        const rect = anchor?.getBoundingClientRect()
        return rect && { top: rect.bottom + window.scrollY + 8, left: rect.left + window.scrollX }
      }}
      onClose={onClose}
    >
      {lemma && surface.toLowerCase() !== lemma && title === lemma && <p className="vw-form" lang="en">{surface} → {lemma}</p>}
      {entry ? <p className="vw-meaning">{entry.ko}</p>
        : glossary ? <p className="vw-meaning vw-missing">사전에 없는 단어예요. 문장 뜻을 참고해 보세요.</p>
          : <p className="vw-meaning vw-missing" role="status">사전을 불러오는 중이에요.</p>}
      {entry?.med && <p className="vw-med"><span aria-hidden="true">💊 </span>{entry.med}</p>}
      {parts.length > 0 && (
        <p className="vw-parts">낱말로 보기: {parts.map((term) => (
          <button key={term.lemma} type="button" className="vw-link" lang="en" onClick={() => onOpen({ ...word, lemma: term.lemma, surface: surface.slice(term.start, term.end) })}>{term.lemma}</button>
        ))}</p>
      )}
      {phrase && lemma !== phrase.lemma && (
        <p className="vw-parts">묶어서 보기: <button type="button" className="vw-link" lang="en" onClick={() => onOpen({ ...word, lemma: phrase.lemma })}>{phrase.lemma}</button></p>
      )}
      {sentence && block && (
        <div className="vw-section">
          <p className="vw-label">이 문장에서 · {blockLabel(block)}</p>
          <p className="vw-sentence" lang="en">{highlight(sentence, surface)}</p>
          <button type="button" className="vw-link" aria-expanded={showKorean} onClick={() => setShowKorean((value) => !value)}>
            {showKorean ? '문장 뜻 접기' : '이 문장 뜻 보기'}
          </button>
          {showKorean && <p className="vw-ko">{block.ko}</p>}
        </div>
      )}
      {lemma && glossary && examples.length > 0 && (
        <div className="vw-section">
          <p className="vw-label">다른 문제 예문 · 이 단어는 {questionCount}문제에 나와요</p>
          <ul className="vw-examples">
            {examples.slice(0, more ? 6 : 2).map((item) => {
              const example = exampleOf(item, lemma, glossary)
              return (
                <li key={`${item.questionId}-${item.kind}-${item.optionId ?? ''}`}>
                  <p lang="en">{highlight(example.sentence, example.surface)}</p>
                  <details><summary>한국어</summary><p>{item.ko}</p></details>
                </li>
              )
            })}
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
    </CardFrame>
  )
}

/** The meaning of a dragged part: its words, and the Korean original of the text it comes from. */
function SelectionCard({ part, glossary, onClose }: { part: Selected; glossary?: Glossary; onClose: () => void }) {
  const terms = glossary ? termsIn(part.text, glossary).filter(({ lemma }) => worthListing(lemma, glossary)) : []
  // "heart failure" already explains "heart" and "failure".
  const covered = new Set(terms.filter(({ lemma }) => isPhrase(lemma)).flatMap(({ lemma }) => lemma.split(' ')))
  return (
    <CardFrame title="선택한 부분" name="선택한 부분 뜻" sound={part.text} at={() => ({ top: part.top, left: part.left })} onClose={onClose}>
      <p className="vw-sentence" lang="en">{part.text}</p>
      {!glossary && <p className="vw-meaning vw-missing" role="status">사전을 불러오는 중이에요.</p>}
      {glossary && terms.length > 0 && (
        <dl className="vw-terms">
          {terms.filter(({ lemma }) => !covered.has(lemma)).map(({ lemma, start, end }) => (
            <div key={lemma}><dt lang="en">{displayWord(lemma, part.text.slice(start, end), glossary)}</dt><dd>{glossary.entries[lemma].ko}</dd></div>
          ))}
        </dl>
      )}
      <div className="vw-section">
        <p className="vw-label">이 부분이 들어 있는 {blockLabel(part.block)}의 한국어</p>
        <p className="vw-ko">{part.block.ko}</p>
      </div>
    </CardFrame>
  )
}

/** Marks every place where the word, as written, appears in the sentence. */
export function highlight(sentence: string, surface: string) {
  const escaped = surface.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return sentence.split(new RegExp(`\\b(${escaped})\\b`, 'i')).map((text, index) => index % 2 ? <mark key={index}>{text}</mark> : text)
}

/** The tools above an English question: Korean side by side, word mode for options, and the word list. */
export function WordTools({ questionId, korean, onKorean, wordMode, onWordMode, graded, onUse }: {
  questionId: string
  korean: boolean
  onKorean: (value: boolean) => void
  wordMode: boolean
  onWordMode: (value: boolean) => void
  graded: boolean
  onUse?: () => void
}) {
  const [listOpen, setListOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  return (
    <div className="vw-tools" data-word-help>
      <button type="button" aria-pressed={korean} onClick={() => onKorean(!korean)}>한국어 함께 보기</button>
      {!graded && <button type="button" aria-pressed={wordMode} onClick={() => onWordMode(!wordMode)}>단어 찾기</button>}
      <button ref={opener} type="button" onClick={() => { onUse?.(); setListOpen(true) }}>이 문제 단어 보기</button>
      {wordMode && !graded && <p className="vw-mode-note" role="status">단어 찾기 중 · 답을 고르려면 끄세요</p>}
      {listOpen && <QuestionWords questionId={questionId} graded={graded} kind="english" onClose={() => { setListOpen(false); opener.current?.focus() }} />}
    </div>
  )
}

/** While reading in Korean: the English names of the medical terms in this question. */
export function KoreanTools({ questionId, graded }: { questionId: string; graded: boolean }) {
  const [listOpen, setListOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  return (
    <div className="vw-tools">
      <button ref={opener} type="button" onClick={() => setListOpen(true)}>영어 용어 보기</button>
      {listOpen && <QuestionWords questionId={questionId} graded={graded} kind="korean" onClose={() => { setListOpen(false); opener.current?.focus() }} />}
    </div>
  )
}

function QuestionWords({ questionId, graded, kind, onClose }: { questionId: string; graded: boolean; kind: 'english' | 'korean'; onClose: () => void }) {
  const help = useWordHelp()
  const book = useVocab()
  const heading = useRef<HTMLHeadingElement>(null)
  const cardOpen = !!help?.cardOpen
  const request = help?.request
  useEffect(() => { request?.() }, [request])
  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => {
    // Escape closes the word card first, then this list.
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !cardOpen) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, cardOpen])
  const titleId = `vw-list-title-${kind}`
  const glossary = help?.glossary
  const list = useMemo(() => {
    if (!help || !glossary) return []
    const blocks = help.blocksFor(questionId).filter((block) => graded || block.kind !== 'explanation')
    if (kind === 'korean') return koreanTerms(blocks, glossary)
    const words = new Map<string, { lemma: string; ko: string; surface: string; block: TextBlock; start: number }>()
    for (const block of blocks) for (const { lemma, start, end } of termsIn(block.en, glossary)) {
      if (!words.has(lemma) && worthListing(lemma, glossary)) words.set(lemma, { lemma, ko: glossary.entries[lemma].ko, surface: block.en.slice(start, end), block, start })
    }
    const rank = (lemma: string) => glossary.entries[lemma].med ? 0 : isPhrase(lemma) ? 1 : 2
    return [...words.values()].sort((left, right) => rank(left.lemma) - rank(right.lemma) || left.lemma.localeCompare(right.lemma))
  }, [help, glossary, questionId, graded, kind])
  if (!help) return null
  return (
    <div className="vw-list" role="dialog" aria-labelledby={titleId}>
      <div className="vw-card-head">
        <h2 id={titleId} ref={heading} tabIndex={-1}>{kind === 'korean' ? '이 문제 영어 용어' : '이 문제 단어'}</h2>
        <button type="button" className="vw-icon vw-close" aria-label="닫기" onClick={onClose}>✕</button>
      </div>
      {!glossary ? <p role="status">사전을 불러오는 중이에요.</p> : list.length === 0 ? <p>이 문제에는 정리된 용어가 없어요.</p> : (
        <ul>
          {list.map(({ lemma, ko, surface, block, start }) => {
            const name = displayWord(lemma, surface, glossary)
            const english = <strong lang="en">{name}</strong>
            return (
              <li key={lemma}>
                <button type="button" aria-label={`${name} 뜻 보기`} onClick={(event) => help.open({ surface, lemma, block, start, returnTo: event.currentTarget })}>
                  {kind === 'korean' ? <><b className="vw-term-ko">{ko}</b><span>{english}</span></> : <>{english}<span>{ko}</span></>}
                  {book[lemma] && <span className="vw-star" aria-label="저장됨">★</span>}
                  {glossary.entries[lemma].med && <span className="vw-pill" aria-hidden="true">💊</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
