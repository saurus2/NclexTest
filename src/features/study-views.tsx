import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { PublishedConcept } from '../content/published-concepts';
import type { ClientNeed, QuestionDifficulty, QuestionOrigin } from '../domain/models';
import { clientNeeds, difficulties, difficultyDescriptions, difficultyLabels, originDescriptions, originLabels } from '../domain/question-labels';
import { maxSessionQuestions } from '../domain/study';
import { useNotes } from '../storage/notes';
import { NoteEditor } from './note-editor';
import { SelectBar, usePicked } from './review-dashboard';
import { KoreanTools, TappableText, WordTools } from './vocab/word-help';
import type { TextBlock } from '../domain/vocab';
import { randomCheer, randomEndNote } from '../content/cheers';
import '../styles/study.css';
import '../styles/review-filters.css';

export type StudyView = 'bank' | 'quiz' | 'results' | 'review' | 'today' | 'archive' | 'pdf' | 'sources' | 'author' | 'map' | 'mock' | 'past' | 'stats' | 'words';
export type QuestionKind = 'single_select' | 'multiple_select';
/** A one-line love note and a short quote after a miss: warm, small, and out of the way. */
const koreanSideKey = 'nclex-ko-side';
/** "한국어 함께 보기" stays on across questions once turned on. */
function useKoreanSide(): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(() => { try { return localStorage.getItem(koreanSideKey) === '1'; } catch { return false; } });
  return [value, (next) => { setValue(next); try { localStorage.setItem(koreanSideKey, next ? '1' : '0'); } catch { /* storage blocked */ } }];
}

function Cheer() {
  // Drawn once per feedback card: a new note on every miss, even on the same question.
  const [{ note, quote }] = useState(() => randomCheer());
  return (
    <aside className="study-cheer" aria-label="응원 한마디">
      <p className="study-cheer-note">{note}</p>
      <p className="study-cheer-quote">“{quote.text}” <span>— {quote.by}</span></p>
    </aside>
  );
}

function EndNote() {
  const [note] = useState(() => randomEndNote());
  return <p className="study-cheer-end">{note}</p>;
}

export type ReviewTab = 'incorrect' | 'bookmarked' | 'notes';

export interface BankQuestionSummary {
  id: string;
  topic: string;
  category: string;
  kind: QuestionKind;
  prompt: string;
  language?: string;
  origin?: QuestionOrigin;
  difficulty?: QuestionDifficulty;
}

export function QuestionBadges({ origin, difficulty }: { origin?: QuestionOrigin; difficulty?: QuestionDifficulty }) {
  if (!origin && !difficulty) return null;
  return (
    <span className="study-badges">
      {origin && <span className={`study-badge origin-${origin}`} title={originDescriptions[origin]} aria-label={`출처 ${originLabels[origin]}`}>{originLabels[origin]}</span>}
      {difficulty && (
        <span className={`study-badge level-${difficulty}`} title={difficultyDescriptions[difficulty]} aria-label={`난이도 ${difficultyLabels[difficulty]}`}>
          <span className="study-level-bars" aria-hidden="true">{[1, 2, 3].map((bar) => <i key={bar} className={bar <= difficulty ? 'on' : undefined} />)}</span>
          {difficultyLabels[difficulty]}
        </span>
      )}
    </span>
  );
}

export interface QuizQuestion extends BankQuestionSummary {
  options: readonly { id: string; text: string }[];
}

export interface QuizFeedback {
  correct: boolean;
  correctOptionIds: readonly string[];
  rationale: string;
  concept?: PublishedConcept;
  /** +/− score: hits and misses among the chosen options, and the points out of maxPoints. */
  score?: { points: number; maxPoints: number; hits: number; misses: number };
}

export type QuestionLanguageChoice = 'ko' | 'en';

export function LanguageToggle({ language, onChange }: { language: QuestionLanguageChoice; onChange: (language: QuestionLanguageChoice) => void }) {
  return (
    <div className="study-language-toggle" role="group" aria-label="문제 언어">
      <button type="button" aria-pressed={language === 'ko'} onClick={() => onChange('ko')}>한국어</button>
      <button type="button" aria-pressed={language === 'en'} onClick={() => onChange('en')} lang="en">English</button>
    </div>
  );
}

export function scoreLabel(points: number, maxPoints: number) {
  return points === maxPoints ? '정답' : points > 0 ? '부분 정답' : '오답';
}

function RationaleLinks({ concept }: { concept: PublishedConcept }) {
  return (
    <div className="study-rationale-links">
      <Link to={`/archive?scope=public&topic=${concept.id}`}>개념 정리</Link>
      <a href={concept.reference.url} target="_blank" rel="noreferrer">{concept.reference.label}</a>
    </div>
  );
}

const questionKindLabels: Record<QuestionKind, string> = {
  single_select: '단일 선택',
  multiple_select: '복수 선택',
};

export function StudyShell({
  view,
  onBank,
  onArchive,
  onPdf,
  onMap,
  onSources,
  onAuthor,
  onReview,
  onToday,
  onMock,
  onPast,
  onStats,
  onWords,
  onExit,
  children,
}: {
  view: StudyView;
  onBank: () => void;
  onArchive?: () => void;
  onPdf?: () => void;
  onMap?: () => void;
  onSources?: () => void;
  onAuthor?: () => void;
  onReview?: () => void;
  onToday?: () => void;
  onMock?: () => void;
  onPast?: () => void;
  onStats?: () => void;
  onWords?: () => void;
  /** Mock exam focus mode: only this exit button in the header. */
  onExit?: () => void;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const moreMenuId = useId();
  const moreButton = useRef<HTMLButtonElement>(null);
  const moreItems = [
    { label: '오늘 복습', view: 'today', action: onToday },
    { label: '오답·북마크', view: 'review', action: onReview },
    { label: '단어장', view: 'words', action: onWords },
    { label: '내 학습 분석', view: 'stats', action: onStats },
    { label: '학습 지도', view: 'map', action: onMap },
    { label: '기출 모음', view: 'past', action: onPast },
    // Maintainer tools (local dev server only).
    { label: 'PDF 학습', view: 'pdf', action: onPdf },
    { label: '자료 현황', view: 'sources', action: onSources },
    { label: '새 문항 제작', view: 'author', action: onAuthor },
  ].filter(({ action }) => action);
  const hasNav = !!onArchive || moreItems.length > 0;

  // Listen on the document: after a touch tap (or a click in Safari) focus may not be inside the nav.
  useEffect(() => {
    if (!expanded) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !moreButton.current?.getClientRects().length) return;
      setExpanded(false);
      moreButton.current.focus();
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [expanded]);

  function go(action: () => void) {
    setExpanded(false);
    action();
  }

  return (
    <div className="study-app">
      <header className="study-header">
        <div className={`study-header-inner${hasNav ? ' study-header-with-nav' : ''}`}>
          {onExit ? (
            <span className="study-brand study-brand-static"><span className="study-brand-mark" aria-hidden="true">✦</span>모의고사 진행 중</span>
          ) : (
            <button className="study-brand" type="button" onClick={() => go(onBank)}>
              <span className="study-brand-mark" aria-hidden="true">💗</span>
              지원이의 공부방
            </button>
          )}
          {onExit && <button className="study-header-link study-exit" type="button" onClick={onExit}>나가기 <span className="study-visually-hidden">(시간은 계속 흘러요)</span></button>}
          <div className="study-header-links">
            {hasNav && (
              <nav className="study-menu" aria-label="학습 메뉴">
                <button className="study-header-link" type="button" onClick={() => go(onBank)} aria-current={view === 'bank' || view === 'quiz' || view === 'results' ? 'page' : undefined}>
                  문제 풀기
                </button>
                {onArchive && (
                  <button className="study-header-link" type="button" onClick={() => go(onArchive)} aria-current={view === 'archive' ? 'page' : undefined}>
                    개념 정리
                  </button>
                )}
                {onMock && (
                  <button className="study-header-link" type="button" onClick={() => go(onMock)} aria-current={view === 'mock' ? 'page' : undefined}>
                    모의고사
                  </button>
                )}
                {moreItems.length > 0 && (
                  <>
                    <button
                      className="study-header-link study-menu-toggle"
                      type="button"
                      ref={moreButton}
                      aria-expanded={expanded}
                      aria-controls={moreMenuId}
                      data-active={moreItems.some((item) => item.view === view) || undefined}
                      onClick={() => setExpanded((open) => !open)}
                    >
                      더보기 <span className="study-menu-chevron" aria-hidden="true" />
                    </button>
                    <div className={`study-menu-extra${expanded ? ' study-menu-extra-open' : ''}`} id={moreMenuId}>
                      {moreItems.map(({ label, view: itemView, action }) => action && (
                        <button key={itemView} className="study-header-link" type="button" onClick={() => go(action)} aria-current={view === itemView ? 'page' : undefined}>{label}</button>
                      ))}
                    </div>
                  </>
                )}
              </nav>
            )}
          </div>
        </div>
      </header>
      <main className="study-main">{children}</main>
    </div>
  );
}

export function StudyError({ message }: { message?: string }) {
  return message ? <p className="study-message study-message-error" role="alert">{message}</p> : null;
}

export interface BankFilters {
  search: string;
  category: string;
  kind: QuestionKind | '';
  difficulty: QuestionDifficulty | '';
  origin: QuestionOrigin | '';
  need: ClientNeed | '';
  /** Origins present in the bank; the origin filter shows only when there is a choice. */
  origins: readonly QuestionOrigin[];
  topic?: string;
  categories: readonly { id: string; label: string }[];
  count: number;
  onSearch: (value: string) => void;
  onCategory: (value: string) => void;
  onKind: (value: QuestionKind | '') => void;
  onDifficulty: (value: QuestionDifficulty | '') => void;
  onOrigin: (value: QuestionOrigin | '') => void;
  onNeed: (value: ClientNeed | '') => void;
  onClearTopic: () => void;
  onCount: (value: number) => void;
  onReset: () => void;
}

export function BankView({
  questions,
  onStart,
  resume,
  onResume,
  onStartNew,
  onStartQuestion,
  filters,
  language,
  onLanguage,
  extra,
  busy = false,
  error,
}: {
  questions: readonly BankQuestionSummary[];
  /** Shown between the intro and the question list. */
  extra?: ReactNode;
  language?: QuestionLanguageChoice;
  onLanguage?: (language: QuestionLanguageChoice) => void;
  onStart: () => void;
  resume?: { position: number; total: number };
  onResume?: () => void;
  onStartNew?: () => void;
  onStartQuestion?: (id: string) => void;
  filters?: BankFilters;
  busy?: boolean;
  error?: string;
}) {
  const active = !!resume && !!onResume;
  const maxCount = Math.min(maxSessionQuestions, questions.length);
  return (
    <>
      <section className="study-bank-intro" aria-labelledby="bank-heading">
        <h1 id="bank-heading">지원이의 NCLEX 연습장</h1>
        <p>오늘도 한 문제씩, 간호사 지원이에게 가까워지는 중이에요 🌷</p>
        {language && onLanguage && <LanguageToggle language={language} onChange={onLanguage} />}
        <div className="study-actions study-bank-actions">
          {resume && onResume && (
            <button className="study-button" type="button" onClick={onResume} disabled={busy}>
              이어 풀기<span className="study-resume-position">{resume.position}/{resume.total}</span>
            </button>
          )}
          {(!active || onStartNew) && (
            <button
              className={`study-button${active ? ' study-button-secondary' : ''}`}
              type="button"
              onClick={active ? onStartNew : onStart}
              disabled={busy || !maxCount}
            >
              {active ? '새 세션 시작' : '연습 시작'} <span aria-hidden="true">→</span>
            </button>
          )}
        </div>
        <StudyError message={error} />
      </section>

      {extra}

      <section className="study-bank-list" aria-labelledby="bank-questions-heading">
        <div className="study-section-heading">
          <h2 id="bank-questions-heading">연습 문제</h2>
          <span role="status">{questions.length}문항</span>
        </div>
        {filters && (
          <div className="study-filters">
            <label className="study-filter-search">
              <span>문제 검색</span>
              <input type="search" value={filters.search} placeholder="한국어 또는 영어로 검색" onChange={(event) => filters.onSearch(event.currentTarget.value)} />
            </label>
            <label>
              <span>분야</span>
              <select value={filters.category} onChange={(event) => filters.onCategory(event.currentTarget.value)}>
                <option value="">전체 분야</option>
                {filters.categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
              </select>
            </label>
            <label>
              <span>문항 형식</span>
              <select value={filters.kind} onChange={(event) => {
                const value = event.currentTarget.value;
                filters.onKind(value === 'single_select' || value === 'multiple_select' ? value : '');
              }}>
                <option value="">전체 형식</option>
                <option value="single_select">단일 선택</option>
                <option value="multiple_select">복수 선택</option>
              </select>
            </label>
            <label>
              <span>난이도</span>
              <select value={filters.difficulty} onChange={(event) => {
                const value = Number(event.currentTarget.value);
                filters.onDifficulty(value === 1 || value === 2 || value === 3 ? value : '');
              }}>
                <option value="">전체 난이도</option>
                {difficulties.map((level) => <option key={level} value={level}>{difficultyLabels[level]}</option>)}
              </select>
            </label>
            <label>
              <span>출제 영역</span>
              <select value={filters.need} onChange={(event) => {
                const value = clientNeeds.find(({ id }) => id === event.currentTarget.value);
                filters.onNeed(value?.id ?? '');
              }}>
                <option value="">전체 영역</option>
                {clientNeeds.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            {filters.origins.length > 1 && (
              <label>
                <span>출처</span>
                <select value={filters.origin} onChange={(event) => {
                  const value = filters.origins.find((origin) => origin === event.currentTarget.value);
                  filters.onOrigin(value ?? '');
                }}>
                  <option value="">전체 출처</option>
                  {filters.origins.map((origin) => <option key={origin} value={origin}>{originLabels[origin]}</option>)}
                </select>
              </label>
            )}
            <label>
              <span>문제 수</span>
              <select value={maxCount ? Math.min(Math.max(filters.count, 1), maxCount) : 0} disabled={!maxCount} onChange={(event) => filters.onCount(Number(event.currentTarget.value))}>
                {!maxCount && <option value={0}>0</option>}
                {Array.from({ length: maxCount }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count}</option>)}
              </select>
            </label>
          </div>
        )}
        {filters?.topic && (
          <div className="study-topic-filter">
            <span>주제 · {filters.topic}</span>
            <button type="button" className="study-button study-button-secondary" onClick={filters.onClearTopic}>전체 주제</button>
          </div>
        )}
        {questions.length ? (
          <ul className="study-question-list">
            {questions.map((question) => (
              <li key={question.id} className="study-question-preview">
                <div className="study-question-meta">
                  <span>{question.category}</span>
                  <span>{questionKindLabels[question.kind]}</span>
                  <QuestionBadges origin={question.origin} difficulty={question.difficulty} />
                </div>
                <h3>{question.topic}</h3>
                <p lang={question.language}>{question.prompt}</p>
                {onStartQuestion && (
                  <button
                    className="study-button study-button-secondary study-start-question"
                    type="button"
                    aria-label={`${question.topic} 문제 풀기`}
                    onClick={() => onStartQuestion(question.id)}
                    disabled={busy}
                  >문제 풀기 <span aria-hidden="true">↗</span></button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="study-empty">
            <p>{busy ? '문제를 불러오는 중입니다.' : filters ? '조건에 맞는 문제가 없습니다.' : '연습할 문제가 없습니다.'}</p>
            {!busy && filters && (filters.search || filters.category || filters.kind || filters.difficulty || filters.origin || filters.need || filters.topic) && (
              <button className="study-button study-button-secondary" type="button" onClick={filters.onReset}>필터 초기화</button>
            )}
          </div>
        )}
      </section>
    </>
  );
}

export function QuizView({
  question,
  position,
  total,
  selectedIds,
  feedback,
  onSelect,
  onSubmit,
  onNext,
  onSkip,
  bookmarked = false,
  onToggleBookmark,
  bookmarkBusy = false,
  notice,
  busy = false,
  submitDisabled = false,
  error,
  language,
  onLanguage,
  timer,
  mockMode = false,
  reviewControls,
  notes = false,
  english,
  termsFor,
  onHelp,
}: {
  /** Show the wrong-answer note editor under the feedback (practice only). */
  notes?: boolean;
  /** English text with its Korean original: turns on word help (not during a mock exam). */
  english?: { questionId: string; ko: { stem: string; options: Record<string, string>; explanation: string } };
  /** Question id when reading in Korean: offers the English names of its medical terms. */
  termsFor?: string;
  /** Called when word or sentence help is used before the answer is submitted. */
  onHelp?: () => void;
  question: QuizQuestion;
  timer?: ReactNode;
  mockMode?: boolean;
  /** Replaces submit/skip in a review-mode mock exam (previous, flag, next, review). */
  reviewControls?: ReactNode;
  language?: QuestionLanguageChoice;
  onLanguage?: (language: QuestionLanguageChoice) => void;
  position: number;
  total: number;
  selectedIds: readonly string[];
  feedback?: QuizFeedback;
  onSelect: (ids: string[]) => void;
  onSubmit: () => void;
  onNext: () => void;
  onSkip?: () => void;
  bookmarked?: boolean;
  onToggleBookmark?: () => void;
  bookmarkBusy?: boolean;
  notice?: string;
  busy?: boolean;
  submitDisabled?: boolean;
  error?: string;
}) {
  const name = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const help = english && !mockMode ? english : undefined;
  const [korean, setKorean] = useKoreanSide();
  const [wordMode, setWordMode] = useState(false);
  useEffect(() => { setWordMode(false); }, [help?.questionId]);
  const graded = !!feedback;
  const showingKorean = !!help && korean;
  // Help used before answering is marked, so results can tell it apart from unaided answers.
  const onUse = graded ? undefined : onHelp;
  useEffect(() => { if (showingKorean) onUse?.(); }, [showingKorean, onUse]);
  const block = (kind: 'stem' | 'option' | 'explanation', en: string, ko: string, optionId?: string) => ({ questionId: help?.questionId ?? '', kind, en, ko, optionId });
  const feedbackHeading = useRef<HTMLHeadingElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const focusNext = useRef(false);
  const multiple = question.kind === 'multiple_select';
  const canSubmit = !feedback && !busy && !submitDisabled && selectedIds.length > 0;

  useEffect(() => {
    heading.current?.focus();
  }, [question.id]);

  useEffect(() => {
    if (feedback && focusNext.current) {
      focusNext.current = false;
      feedbackHeading.current?.focus();
    }
    if (error) focusNext.current = false;
  }, [feedback, error]);

  return (
    <div className="study-quiz">
      {notice && <p className="study-notice" role="status">{notice}</p>}
      {timer}
      {language && onLanguage && <LanguageToggle language={language} onChange={onLanguage} />}
      <div className={`study-progress${mockMode ? ' study-visually-hidden' : ''}`}>
        <span>풀이 진행</span>
        <span><strong>{position}</strong> / {total}</span>
        <progress aria-label="현재 문항 위치" value={position} max={total} />
      </div>
      <section className="study-quiz-card" aria-labelledby={`${name}-heading`}>
        <div className="study-quiz-heading-row">
          <div className="study-question-meta">
            <span>{question.category}</span>
            <span>{questionKindLabels[question.kind]}</span>
            {!mockMode && <QuestionBadges origin={question.origin} difficulty={question.difficulty} />}
          </div>
          {onToggleBookmark && (
            <button className="study-bookmark" type="button" aria-pressed={bookmarked} onClick={onToggleBookmark} disabled={bookmarkBusy}>
              <span aria-hidden="true">{bookmarked ? '★' : '☆'}</span> 북마크
            </button>
          )}
        </div>
        <h1 id={`${name}-heading`} ref={heading} tabIndex={-1}>{question.topic}</h1>
        {help && <WordTools questionId={help.questionId} korean={korean} onKorean={setKorean} wordMode={wordMode} onWordMode={setWordMode} graded={graded} onUse={onUse} />}
        {!help && termsFor && !mockMode && <KoreanTools key={termsFor} questionId={termsFor} graded={graded} />}
        <form onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) {
            focusNext.current = document.activeElement === submitButton.current;
            onSubmit();
          }
        }}>
          <fieldset className="study-answers" disabled={!!feedback} aria-describedby={`${name}-hint`}>
            <legend lang={question.language}>{help
              ? <><TappableText text={question.prompt} block={block('stem', question.prompt, help.ko.stem)} onUse={onUse} />{korean && <span className="vw-ko-line" lang="ko">{help.ko.stem}</span>}</>
              : question.prompt}</legend>
            <p id={`${name}-hint`} className="study-answer-hint">
              {question.language === 'en'
                ? <span lang="en">{multiple ? 'Select all that apply.' : 'Select one answer.'}</span>
                : multiple ? '해당하는 답을 모두 선택하세요.' : '답을 하나 선택하세요.'}
              {multiple && ' 맞게 고른 보기 +1점, 틀리게 고른 보기 −1점(문항 최저 0점)으로 채점합니다.'}
            </p>
            <div className="study-option-list">
              {question.options.map((option, index) => {
                const selected = selectedIds.includes(option.id);
                const correct = feedback?.correctOptionIds.includes(option.id);
                const tone = feedback && correct ? ' correct' : feedback && selected ? ' incorrect' : selected ? ' selected' : '';
                return (
                  <label key={option.id} className={`study-option${tone}`}>
                    <input
                      type={multiple ? 'checkbox' : 'radio'}
                      name={name}
                      checked={selected}
                      onChange={(event) => {
                        if (!multiple) onSelect([option.id]);
                        else if (event.currentTarget.checked) onSelect([...selectedIds, option.id]);
                        else onSelect(selectedIds.filter((id) => id !== option.id));
                      }}
                    />
                    <span className="study-option-content">
                      <span className="study-option-letter" aria-hidden="true">{index + 1}</span>
                      <span className="study-option-text" lang={question.language}>{help && (feedback || wordMode)
                        ? <TappableText text={option.text} block={block('option', option.text, help.ko.options[option.id] ?? '', option.id)} capture={!feedback} onUse={onUse} />
                        : option.text}{help && korean && <span className="vw-ko-line" lang="ko">{help.ko.options[option.id]}</span>}</span>
                    </span>
                    {feedback && (correct || selected) && (
                      <span className="study-option-status">
                        {correct ? selected ? '선택한 정답' : '정답' : '선택한 오답'}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div aria-live="polite" aria-atomic="true">
            {feedback && (
              <section className={`study-feedback${feedback.correct ? ' correct' : feedback.score && feedback.score.points > 0 ? ' partial' : ' incorrect'}`} aria-label="채점 결과">
                <h2 ref={feedbackHeading} tabIndex={-1}>{feedback.score ? `${scoreLabel(feedback.score.points, feedback.score.maxPoints)}입니다` : feedback.correct ? '정답입니다' : '오답입니다'}</h2>
                {multiple && feedback.score && (
                  <p className="study-feedback-score">
                    맞게 고른 보기 {feedback.score.hits}개 +{feedback.score.hits}, 틀리게 고른 보기 {feedback.score.misses}개 −{feedback.score.misses} → <strong>{feedback.score.points}/{feedback.score.maxPoints}점</strong>
                  </p>
                )}
                <p lang={question.language}>{help ? <TappableText text={feedback.rationale} block={block('explanation', feedback.rationale, help.ko.explanation)} /> : feedback.rationale}</p>
                {help && korean && <p className="vw-ko-line">{help.ko.explanation}</p>}
                {notes && !feedback.correct && <Cheer />}
                {feedback.concept && <RationaleLinks concept={feedback.concept} />}
                {notes && <NoteEditor key={question.id} questionId={question.id} defaultOpen={!feedback.correct} />}
              </section>
            )}
          </div>
          <StudyError message={error} />
          <div className={`study-actions study-quiz-actions${mockMode ? ' study-quiz-actions-sticky' : ''}`}>
            {reviewControls ?? (feedback ? (
              <button className="study-button" type="button" onClick={onNext} disabled={busy}>
                {position === total ? '결과 보기' : '다음 문제'} <span aria-hidden="true">→</span>
              </button>
            ) : (
              <>
                {onSkip && <button className="study-button study-button-secondary" type="button" onClick={onSkip} disabled={busy}>건너뛰기</button>}
                <button className="study-button" ref={submitButton} type="submit" disabled={!canSubmit}>
                  답 제출
                </button>
              </>
            ))}
          </div>
        </form>
      </section>
    </div>
  );
}

export interface ReviewEntry {
  id: string;
  question?: BankQuestionSummary;
  unavailableLabel?: string;
  /** Small labels under the prompt: difficulty, last result, date… */
  tags?: readonly { text: string; tone?: string }[];
}

export interface ReviewEntryGroup { key: string; label: string; entries: readonly ReviewEntry[] }

export function ReviewView({
  tab,
  onTab,
  entries,
  groups,
  filterBar,
  dashboard,
  totalCount,
  onStart,
  onRemoveBookmark,
  onCleanMastered,
  masteredCount = 0,
  busy = false,
  error,
}: {
  tab: ReviewTab;
  onTab: (tab: ReviewTab) => void;
  /** Entries after filtering, in display order. */
  entries: readonly ReviewEntry[];
  /** Optional grouping of the same entries. */
  groups?: readonly ReviewEntryGroup[];
  filterBar?: ReactNode;
  /** Summary numbers shown above the tabs. */
  dashboard?: ReactNode;
  /** Entries before filtering, to tell "no items" from "no matches". */
  totalCount?: number;
  onStart: (ids: string[]) => void;
  onRemoveBookmark?: (id: string) => void;
  onCleanMastered?: () => void;
  masteredCount?: number;
  busy?: boolean;
  error?: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const available = entries.flatMap((entry) => entry.question ? [entry.id] : []);
  const filtered = totalCount !== undefined && totalCount !== entries.length;
  const listLabel = tab === 'incorrect' ? '남은 오답 문항' : tab === 'notes' ? '메모한 문항' : '북마크 문항';
  const pick = usePicked(maxSessionQuestions);
  const notes = useNotes();

  useEffect(() => {
    heading.current?.focus();
  }, []);

  function renderEntry({ id, question, unavailableLabel, tags }: ReviewEntry) {
    return (
      <li key={id} className="study-review-entry">
        <div>
          {question ? (
            <>
              <div className="study-question-meta"><span>{question.category}</span><span>{questionKindLabels[question.kind]}</span></div>
              <h2>{question.topic}</h2>
              <p lang={question.language}>{question.prompt}</p>
              {tags && tags.length > 0 && (
                <div className="review-row-tags">{tags.map(({ text, tone }) => <span key={text} className={tone}>{text}</span>)}</div>
              )}
              {tab === 'notes'
                ? <NoteEditor questionId={id} defaultOpen label="내 메모" />
                : notes[id] && <p className="review-note-preview"><span aria-hidden="true">📝 </span><span className="study-visually-hidden">내 메모: </span>{notes[id].text}</p>}
              <label className="review-pick">
                <input type="checkbox" checked={pick.has(id)} disabled={!pick.has(id) && pick.full} onChange={() => pick.toggle(id)} />
                골라서 풀기<span className="study-visually-hidden">: {question.topic}</span>
              </label>
            </>
          ) : (
            <>
              <h2>{unavailableLabel ?? '이용할 수 없는 문항'}</h2>
              <p>현재 문제은행에서 이 문항을 찾을 수 없습니다.</p>
            </>
          )}
        </div>
        <div className="study-actions">
          {question && (
            <button className="study-button study-button-secondary" type="button" onClick={() => onStart([id])} disabled={busy} aria-label={`${question.topic} 다시 풀기`}>
              다시 풀기
            </button>
          )}
          {tab === 'bookmarked' && onRemoveBookmark && (
            <button className="study-bookmark" type="button" onClick={() => onRemoveBookmark(id)} disabled={busy} aria-label={`${question?.topic ?? unavailableLabel ?? '이용할 수 없는 문항'} 북마크 제거`}>
              북마크 제거
            </button>
          )}
        </div>
      </li>
    );
  }

  return (
    <section className="study-review" aria-labelledby="study-review-heading">
      <h1 id="study-review-heading" ref={heading} tabIndex={-1}>복습</h1>
      {dashboard}
      <div className="study-review-toolbar">
        <div className="study-tab-group" role="group" aria-label="복습 목록">
          <button type="button" aria-pressed={tab === 'incorrect'} onClick={() => onTab('incorrect')}>틀린 문제</button>
          <button type="button" aria-pressed={tab === 'bookmarked'} onClick={() => onTab('bookmarked')}>북마크</button>
          <button type="button" aria-pressed={tab === 'notes'} onClick={() => onTab('notes')}>내 메모</button>
        </div>
        {available.length > 0 && (
          <button className="study-button" type="button" onClick={() => onStart(available)} disabled={busy}>
            {available.length > maxSessionQuestions
              ? `처음 ${maxSessionQuestions}문항 다시 풀기`
              : filtered ? `필터된 ${available.length}문항 다시 풀기` : '전체 다시 풀기'} <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
      {filterBar}
      {tab === 'bookmarked' && onCleanMastered && masteredCount > 0 && (
        <p className="review-mastered">
          최근 2번 연속 맞힌 북마크가 {masteredCount}개 있어요.
          <button type="button" className="review-reset" disabled={busy} onClick={onCleanMastered}>극복한 북마크 정리</button>
        </p>
      )}
      <StudyError message={error} />
      {entries.length > 0 ? (
        groups && groups.length > 0 && groups[0].label ? (
          <div className="review-groups">
            {groups.map((group) => (
              <details key={group.key} className="review-group" open>
                <summary><span className="review-group-title"><strong>{group.label}</strong> <span>{group.entries.length}문항</span></span></summary>
                <div className="review-group-actions">
                  <button type="button" className="study-button study-button-secondary" disabled={busy} onClick={() => onStart(group.entries.flatMap((entry) => entry.question ? [entry.id] : []))}>
                    이 묶음 풀기 <span aria-hidden="true">→</span>
                  </button>
                </div>
                <ul className="study-review-list" aria-label={`${group.label} ${listLabel}`}>{group.entries.map(renderEntry)}</ul>
              </details>
            ))}
          </div>
        ) : (
          <ul className="study-review-list" aria-label={listLabel}>{entries.map(renderEntry)}</ul>
        )
      ) : (
        <p className="study-empty" role="status">
          {busy ? '복습 목록을 불러오는 중입니다.'
            : filtered ? '필터에 맞는 문항이 없어요. 필터를 줄여 보세요.'
            : tab === 'incorrect' ? '다시 풀 오답이 없습니다.'
            : tab === 'notes' ? '아직 쓴 메모가 없어요. 문제를 풀고 채점 결과 아래 ‘오답 노트’에 적어 보세요.'
            : '저장한 북마크가 없습니다.'}
        </p>
      )}
      <SelectBar count={pick.picked.length} max={maxSessionQuestions} busy={busy} onClear={pick.clear} onStart={() => { onStart(pick.picked); pick.clear(); }} />
    </section>
  );
}

export function ResultsView({
  total,
  correct,
  incorrect,
  skipped,
  excluded,
  onBank,
  onRestart,
  reattemptIds,
  onReattempt,
  items,
  points,
  partial,
  busy = false,
  error,
  mockReport = false,
}: {
  /** Under a mock report: the score is already shown above, so only the item list and actions remain. */
  mockReport?: boolean;
  total: number;
  correct: number;
  incorrect: number;
  points?: { earned: number; max: number };
  partial?: number;
  skipped?: number;
  excluded?: number;
  onBank: () => void;
  onRestart?: () => void;
  reattemptIds?: readonly string[];
  onReattempt?: (ids: string[]) => void;
  items?: readonly { id: string; prompt: string; correct: boolean; points?: number; maxPoints?: number; language?: string; rationale?: string; concept?: PublishedConcept; helped?: boolean; english?: TextBlock }[];
  busy?: boolean;
  error?: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const graded = correct + incorrect;
  const percent = graded ? Math.round(correct / graded * 100) : undefined;
  const ungraded = total - graded - (skipped ?? 0) - (excluded ?? 0);
  const canReattempt = !!onReattempt && !!reattemptIds?.length;

  useEffect(() => {
    // Under a mock report the report heading takes focus, so the page opens at the top.
    if (!mockReport) heading.current?.focus();
  }, [mockReport]);

  return (
    <section className="study-results" aria-labelledby="results-heading">
      <div className="study-results-heading">
        <h1 id="results-heading" ref={heading} tabIndex={-1}>{mockReport ? '문항 확인' : '연습 결과'}</h1>
        <p>전체 {total}문항 중 {graded}문항을 풀었습니다.</p>
        {!mockReport && graded > 0 && <EndNote />}
      </div>
{!mockReport && (
      <div className="study-score">
        <div className="study-score-main">
          <span>정답률</span>
          <strong>{percent === undefined ? '—' : `${percent}%`}</strong>
          <span>채점한 문항 기준</span>
          {points && points.max > 0 && (
            <span className="study-score-points">부분점수 {points.earned}/{points.max}점 ({Math.round(points.earned / points.max * 100)}%)</span>
          )}
        </div>
        <dl className="study-score-breakdown">
          <div><dt>정답</dt><dd>{correct}</dd></div>
          {partial !== undefined && partial > 0 && <div><dt>부분 정답</dt><dd>{partial}</dd></div>}
          <div><dt>오답</dt><dd>{partial ? incorrect - partial : incorrect}</dd></div>
          {skipped !== undefined && <div><dt>미응답</dt><dd>{skipped}</dd></div>}
          {excluded !== undefined && <div><dt>제외</dt><dd>{excluded}</dd></div>}
          {ungraded > 0 && <div><dt>미채점</dt><dd>{ungraded}</dd></div>}
        </dl>
      </div>
      )}
      {items && items.length > 0 && (
        <section className="study-result-items" aria-labelledby="results-items-heading">
          <h2 id="results-items-heading">문항별 결과</h2>
          {items.some(({ helped }) => helped) && <p className="study-results-helped">💡 단어 뜻이나 한국어를 보고 푼 문항이 {items.filter(({ helped }) => helped).length}개예요. 다음에는 도움 없이도 풀어 봐요.</p>}
          {items.map((item) => (
            <details key={item.id} className="study-result-item">
              <summary>
                <span className={`study-result-status${item.correct ? ' correct' : item.points ? ' partial' : ' incorrect'}`}>
                  {item.maxPoints !== undefined && item.points !== undefined ? scoreLabel(item.points, item.maxPoints) : item.correct ? '정답' : '오답'}
                  {item.maxPoints !== undefined && item.maxPoints > 1 && ` ${item.points}/${item.maxPoints}`}
                </span>
                <span><span lang={item.language}>{item.prompt}</span>{item.helped && <span className="study-result-helped">💡 도움 받음</span>}</span>
              </summary>
              {item.rationale ? <p lang={item.language}>{item.english ? <TappableText text={item.rationale} block={item.english} /> : item.rationale}</p> : <p>확인할 수 있는 해설이 없습니다.</p>}
              {item.concept && <RationaleLinks concept={item.concept} />}
            </details>
          ))}
        </section>
      )}
      <StudyError message={error} />
      <div className="study-actions study-results-actions">
        <button className={`study-button${onRestart || canReattempt ? ' study-button-secondary' : ''}`} type="button" onClick={onBank}>문제은행으로</button>
        {!mockReport && <Link className="study-button study-button-secondary" to="/study-map">학습 지도에서 다음 레슨 <span aria-hidden="true">→</span></Link>}
        {onRestart && (
          <button className={`study-button${canReattempt ? ' study-button-secondary' : ''}`} type="button" onClick={onRestart} disabled={busy}>다시 풀기 <span aria-hidden="true">↻</span></button>
        )}
        {onReattempt && reattemptIds && reattemptIds.length > 0 && (
          <button className="study-button" type="button" onClick={() => onReattempt([...reattemptIds])} disabled={busy}>오답 다시 풀기 <span aria-hidden="true">→</span></button>
        )}
      </div>
    </section>
  );
}
