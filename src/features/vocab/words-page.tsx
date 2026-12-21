import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import type { StudyBank } from '../../app/study-bank'
import { setQuestionLanguage } from '../../app/question-language'
import { Screen } from '../../app/study-screen'
import { isDue, removeWord, reviewWord, useVocab } from '../../storage/vocab'
import type { SavedWord, WordStatus } from '../../storage/vocab'
import { Hero, StatTiles } from '../ui-kit'
import '../../styles/vocab.css'

type Tab = 'all' | 'due' | 'unsure' | 'known'
type Sort = 'recent' | 'due' | 'abc'
const tabLabels: Record<Tab, string> = { all: '전체', due: '오늘 복습할 단어', unsure: '헷갈려요', known: '알아요' }
const statusLabels: Record<WordStatus, string> = { new: '새 단어', unsure: '헷갈려요', known: '알아요', mastered: '익힘' }
const maxCards = 20

function speak(text: string) {
  const synth = window.speechSynthesis
  if (!synth) return
  synth.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-US'
  utterance.rate = 0.9
  synth.speak(utterance)
}

/** Marks the saved word (or its form) inside its sentence. */
function markWord(sentence: string, lemma: string, surface: string) {
  const forms = [surface.toLowerCase(), lemma]
  return sentence.split(/([A-Za-z][A-Za-z'’-]*)/).map((part, index) =>
    index % 2 && forms.some((form) => part.toLowerCase().startsWith(form)) ? <mark key={index}>{part}</mark> : part)
}

function matchesTab(word: SavedWord, tab: Tab) {
  if (tab === 'due') return isDue(word)
  if (tab === 'unsure') return word.review.status === 'unsure'
  if (tab === 'known') return word.review.status === 'known' || word.review.status === 'mastered'
  return true
}

function Flashcards({ words, onDone }: { words: SavedWord[]; onDone: () => void }) {
  const [deck] = useState(() => words.slice(0, maxCards).map(({ lemma }) => lemma))
  const book = useVocab()
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState(false)
  const [tally, setTally] = useState({ known: 0, unsure: 0 })
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [index])
  const word = book[deck[index]]
  const finished = index >= deck.length || !word

  function answer(known: boolean) {
    reviewWord(deck[index], known)
    setTally((value) => known ? { ...value, known: value.known + 1 } : { ...value, unsure: value.unsure + 1 })
    setShown(false)
    setIndex((value) => value + 1)
  }
  useEffect(() => {
    if (finished) return
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest('input, textarea, select')) return
      if (event.key === ' ' && !shown) { event.preventDefault(); setShown(true) }
      else if (shown && event.key === '1') answer(false)
      else if (shown && event.key === '2') answer(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (finished) {
    return (
      <section className="vb-card ui-card" role="region" aria-label="단어 카드">
        <h2 ref={heading} tabIndex={-1}>오늘 단어 공부 끝! 💗</h2>
        <p>알아요 {tally.known} · 헷갈려요 {tally.unsure}</p>
        <button type="button" className="study-button" onClick={onDone}>공부 마치기</button>
      </section>
    )
  }
  const context = word.contexts[0]
  return (
    <section className="vb-card ui-card" role="region" aria-label="단어 카드">
      <progress aria-label="단어 카드 진행" value={index} max={deck.length} />
      <p className="vb-card-count">{index + 1} / {deck.length}</p>
      <h2 ref={heading} tabIndex={-1} lang="en" className="vb-card-word">{word.lemma}</h2>
      {'speechSynthesis' in window && <button type="button" className="vw-icon" aria-label="발음 듣기" onClick={() => speak(word.lemma)}>🔊</button>}
      {context && <p className="vb-card-context" lang="en">{markWord(context.en, word.lemma, word.surface)}</p>}
      {!shown ? (
        <button type="button" className="study-button" onClick={() => setShown(true)}>뜻 보기</button>
      ) : (
        <>
          <p className="vb-card-meaning">{word.meaningKo}</p>
          {word.med && <p className="vw-med"><span aria-hidden="true">💊 </span>{word.med}</p>}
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

export default function WordsPage({ bank }: { bank: StudyBank }) {
  const book = useVocab()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const heading = useRef<HTMLHeadingElement>(null)
  const tab = (params.get('tab') as Tab) in tabLabels ? params.get('tab') as Tab : 'all'
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<'' | 'med' | 'general'>('')
  const [sort, setSort] = useState<Sort>('recent')
  const studying = params.get('mode') === 'study'
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }) }, [studying])

  const words = useMemo(() => Object.values(book), [book])
  const due = words.filter((word) => isDue(word))
  const counts = {
    all: words.length,
    due: due.length,
    unsure: words.filter((word) => word.review.status === 'unsure').length,
    mastered: words.filter((word) => word.review.status === 'mastered').length,
  }
  const q = query.trim().toLowerCase()
  const shown = words
    .filter((word) => matchesTab(word, tab))
    .filter((word) => !kind || (kind === 'med' ? !!word.med : !word.med))
    .filter((word) => !q || word.lemma.includes(q) || word.meaningKo.includes(q))
    .sort((left, right) => sort === 'abc' ? left.lemma.localeCompare(right.lemma)
      : sort === 'due' ? left.review.dueOn.localeCompare(right.review.dueOn)
        : right.savedAt.localeCompare(left.savedAt))
  const studyDeck = due.length ? due : words.filter((word) => word.review.status === 'unsure')
  const setTab = (value: Tab) => setParams(value === 'all' ? {} : { tab: value })
  const known = new Set(bank.practiceQuestions.map(({ id }) => id))

  return (
    <Screen view="words">
      <div className="ui-page vb-page">
        <Hero eyebrow="영어 단어" title="단어장" headingRef={heading}>
          <p>영어로 문제를 풀다 모르는 단어를 누르고 저장하면 여기 모여요. 하루에 조금씩 카드로 익혀요 🌷</p>
        </Hero>
        {studying ? (
          <Flashcards words={studyDeck} onDone={() => setParams(tab === 'all' ? {} : { tab })} />
        ) : words.length === 0 ? (
          <section className="vb-empty ui-card">
            <p className="vb-empty-title">💗 아직 저장한 단어가 없어요</p>
            <p>영어로 문제를 풀다 모르는 단어를 누르고 ‘☆ 단어장에 저장’을 눌러 보세요.</p>
            <button type="button" className="study-button" onClick={() => {
              setQuestionLanguage('en')
              navigate('/')
            }}>영어로 문제 풀러 가기</button>
          </section>
        ) : (
          <>
            <StatTiles label="단어장 요약" items={[
              { value: counts.all, label: '저장한 단어', onClick: () => setTab('all'), active: tab === 'all' },
              { value: counts.due, label: '오늘 복습할 단어', onClick: () => setTab('due'), active: tab === 'due' },
              { value: counts.unsure, label: '헷갈리는 단어', onClick: () => setTab('unsure'), active: tab === 'unsure' },
              { value: counts.mastered, label: '익힌 단어' },
            ]} />
            <div className="vb-actions">
              <button type="button" className="study-button" disabled={!studyDeck.length} onClick={() => setParams({ ...(tab === 'all' ? {} : { tab }), mode: 'study' })}>
                단어 카드 공부 시작 ({Math.min(studyDeck.length, maxCards)}) <span aria-hidden="true">→</span>
              </button>
              {!studyDeck.length && <p className="vb-note">오늘 복습할 단어를 다 했어요 🎉</p>}
            </div>
            <div className="vb-filters">
              <div className="study-tab-group" role="group" aria-label="단어 목록">
                {(Object.keys(tabLabels) as Tab[]).map((value) => (
                  <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}>{tabLabels[value]}</button>
                ))}
              </div>
              <label className="review-search"><span className="study-visually-hidden">단어 검색</span>
                <input type="search" placeholder="영어·뜻 검색" value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
              <label className="vb-select"><span>분야</span>
                <select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
                  <option value="">전체</option><option value="med">의학·약물</option><option value="general">일반</option>
                </select>
              </label>
              <label className="vb-select"><span>정렬</span>
                <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
                  <option value="recent">최근 저장순</option><option value="due">복습 예정순</option><option value="abc">알파벳순</option>
                </select>
              </label>
            </div>
            {shown.length === 0 ? <p className="study-empty">조건에 맞는 단어가 없어요.</p> : (
              <ul className="vb-list" aria-label="저장한 단어">
                {shown.map((word) => {
                  const questionIds = [...new Set(word.contexts.map(({ questionId }) => questionId))].filter((id) => known.has(id))
                  return (
                    <li key={word.lemma} className="vb-item">
                      <details>
                        <summary>
                          <strong lang="en">{word.lemma}</strong>
                          <span className="vb-meaning">{word.meaningKo}</span>
                          <span className={`vb-status vb-status-${word.review.status}`}>{statusLabels[word.review.status]}</span>
                        </summary>
                        <div className="vb-detail">
                          {word.med && <p className="vw-med"><span aria-hidden="true">💊 </span>{word.med}</p>}
                          <p className="vb-due">다음 복습 {word.review.dueOn} · {word.review.reviews}번 공부</p>
                          {word.contexts.map((context) => (
                            <div key={`${context.questionId}-${context.en}`} className="vb-context">
                              <p lang="en">{context.en}</p>
                              <p className="vb-context-ko">{context.ko}</p>
                            </div>
                          ))}
                          <div className="study-actions">
                            {'speechSynthesis' in window && <button type="button" className="study-button study-button-secondary" onClick={() => speak(word.lemma)}>🔊 발음</button>}
                            {questionIds.length > 0 && (
                              <button type="button" className="study-button study-button-secondary" onClick={() => {
                                setQuestionLanguage('en')
                                navigate(`/practice?n=${questionIds.length}&ids=${questionIds.map(encodeURIComponent).join(',')}`)
                              }}>{word.lemma} 나온 문제 풀기</button>
                            )}
                            <button type="button" className="review-reset" onClick={() => removeWord(word.lemma)}>{word.lemma} 단어장에서 빼기</button>
                          </div>
                        </div>
                      </details>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </Screen>
  )
}
