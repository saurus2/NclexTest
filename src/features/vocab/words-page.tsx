import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { StudyBank } from '../../app/study-bank'
import { setQuestionLanguage } from '../../app/question-language'
import { Screen } from '../../app/study-screen'
import { toAnkiText } from '../../domain/vocab'
import { isDue, maxMemoLength, removeWord, setWordMemo, useVocab } from '../../storage/vocab'
import type { SavedWord, WordStatus } from '../../storage/vocab'
import { Hero, StatTiles } from '../ui-kit'
import { cardModes, Flashcards, maxCards } from './flashcards'
import type { CardMode } from './flashcards'
import { speak, useEnglishVoice } from './speech'
import { CommonWords, DrugWords } from './word-lists'
import '../../styles/vocab.css'

type Tab = 'all' | 'due' | 'unsure' | 'known'
type Sort = 'recent' | 'due' | 'abc'
const tabLabels: Record<Tab, string> = { all: '전체', due: '오늘 복습할 단어', unsure: '헷갈려요', known: '알아요' }
const statusLabels: Record<WordStatus, string> = { new: '새 단어', unsure: '헷갈려요', known: '알아요', mastered: '익힘' }

function matchesTab(word: SavedWord, tab: Tab) {
  if (tab === 'due') return isDue(word)
  if (tab === 'unsure') return word.review.status === 'unsure'
  if (tab === 'known') return word.review.status === 'known' || word.review.status === 'mastered'
  return true
}

function downloadAnki(words: readonly SavedWord[]) {
  const url = URL.createObjectURL(new Blob([toAnkiText(words)], { type: 'text/tab-separated-values;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'nclex-words.txt'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function WordMemo({ word }: { word: SavedWord }) {
  const [text, setText] = useState(word.memo ?? '')
  const [status, setStatus] = useState('')
  return (
    <form className="vb-memo" onSubmit={(event) => {
      event.preventDefault()
      try {
        setWordMemo(word.lemma, text)
        setStatus(text.trim() ? '메모를 저장했어요' : '메모를 지웠어요')
      } catch {
        setStatus('브라우저가 저장을 막았어요')
      }
    }}>
      <label>{word.lemma} 메모
        <textarea rows={2} maxLength={maxMemoLength} value={text} placeholder="외우는 방법이나 헷갈린 점을 적어 두세요" onChange={(event) => { setText(event.target.value); setStatus('') }} />
      </label>
      <button type="submit" className="study-button study-button-secondary" disabled={text.trim() === (word.memo ?? '')}>메모 저장</button>
      <span className="vw-toast" role="status">{status}</span>
    </form>
  )
}

function MoreWords() {
  return (
    <nav className="vb-more" aria-label="단어 더 찾기">
      <Link to="/words?mode=common"><strong>자주 나오는 단어 100</strong><span>여러 문제에 나오는 의학 단어부터 미리 공부해요</span></Link>
      <Link to="/words?mode=drugs"><strong>약물 단어 묶음</strong><span>혈압약, 항응고제처럼 같은 계열끼리 외워요</span></Link>
    </nav>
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
  const mode = params.get('mode')
  const requestedCard = params.get('card')
  const cardMode: CardMode = requestedCard === 'ko' || requestedCard === 'spell' ? requestedCard : 'en'
  const voice = useEnglishVoice()
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }) }, [mode])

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
  const go = (next: { tab?: Tab; card?: CardMode; mode?: string }) => {
    const { tab: nextTab, card } = { tab, card: cardMode, ...next }
    setParams({ ...(nextTab === 'all' ? {} : { tab: nextTab }), ...(card === 'en' ? {} : { card }), ...(next.mode ? { mode: next.mode } : {}) })
  }
  const setTab = (value: Tab) => go({ tab: value })
  const known = new Set(bank.practiceQuestions.map(({ id }) => id))

  return (
    <Screen view="words">
      <div className="ui-page vb-page">
        <Hero eyebrow="영어 단어" title="단어장" headingRef={heading}>
          <p>영어로 문제를 풀다 모르는 단어를 누르고 저장하면 여기 모여요. 하루에 조금씩 카드로 익혀요 🌷</p>
        </Hero>
        {mode === 'common' || mode === 'drugs' ? (
          <>
            <button type="button" className="vw-link" onClick={() => go({})}><span aria-hidden="true">← </span>내 단어장으로</button>
            {mode === 'common' ? <CommonWords questions={bank.practiceQuestions} /> : <DrugWords questions={bank.practiceQuestions} />}
          </>
        ) : mode === 'study' && words.length > 0 ? (
          <Flashcards words={studyDeck} mode={cardMode} onDone={() => go({})} />
        ) : words.length === 0 ? (
          <>
          <section className="vb-empty ui-card">
            <p className="vb-empty-title">💗 아직 저장한 단어가 없어요</p>
            <p>영어로 문제를 풀다 모르는 단어를 누르고 ‘☆ 단어장에 저장’을 눌러 보세요.</p>
            <button type="button" className="study-button" onClick={() => {
              setQuestionLanguage('en')
              navigate('/')
            }}>영어로 문제 풀러 가기</button>
          </section>
          <MoreWords />
          </>
        ) : (
          <>
            <StatTiles label="단어장 요약" items={[
              { value: counts.all, label: '저장한 단어', onClick: () => setTab('all'), active: tab === 'all' },
              { value: counts.due, label: '오늘 복습할 단어', onClick: () => setTab('due'), active: tab === 'due' },
              { value: counts.unsure, label: '헷갈리는 단어', onClick: () => setTab('unsure'), active: tab === 'unsure' },
              { value: counts.mastered, label: '익힌 단어' },
            ]} />
            <div className="vb-actions">
              <button type="button" className="study-button" disabled={!studyDeck.length} onClick={() => go({ mode: 'study' })}>
                단어 카드 공부 시작 ({Math.min(studyDeck.length, maxCards)}) <span aria-hidden="true">→</span>
              </button>
              <div className="study-tab-group" role="group" aria-label="카드 방식">
                {(Object.keys(cardModes) as CardMode[]).map((value) => (
                  <button key={value} type="button" aria-pressed={cardMode === value} onClick={() => go({ card: value })}>{cardModes[value]}</button>
                ))}
              </div>
              {!studyDeck.length && <p className="vb-note">오늘 복습할 단어를 다 했어요 🎉</p>}
            </div>
            <MoreWords />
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
                          <WordMemo word={word} />
                          {word.contexts.map((context) => (
                            <div key={`${context.questionId}-${context.en}`} className="vb-context">
                              <p lang="en">{context.en}</p>
                              <p className="vb-context-ko">{context.ko}</p>
                            </div>
                          ))}
                          <div className="study-actions">
                            {voice && <button type="button" className="study-button study-button-secondary" onClick={() => speak(word.lemma)}>🔊 발음</button>}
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
            {shown.length > 0 && (
              <div className="vb-export">
                <button type="button" className="study-button study-button-secondary" onClick={() => downloadAnki(shown)}>보이는 단어 {shown.length}개 Anki 파일로 받기</button>
                <p className="vb-note">Anki에서 ‘파일 → 가져오기’로 열면 카드가 돼요. 단어장 전체 백업은 내 학습 분석에 있어요.</p>
              </div>
            )}
          </>
        )}
      </div>
    </Screen>
  )
}
