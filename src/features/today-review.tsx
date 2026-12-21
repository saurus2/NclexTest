import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { maxSessionQuestions } from '../domain/study';
import type { TodayReviewReason } from '../domain/today-review';
import { SelectBar, usePicked } from './review-dashboard';
import { StudyError } from './study-views';
import type { BankQuestionSummary } from './study-views';

export interface TodayReviewEntry {
  question: BankQuestionSummary;
  kind: TodayReviewReason['kind'];
  reason: string;
  tags?: readonly { text: string; tone?: string }[];
}

export function TodayReviewView({
  entries,
  onStart,
  onBank,
  limit = maxSessionQuestions,
  busy = false,
  loading = false,
  error,
  onRetry,
  filterBar,
  dashboard,
  groups,
  totalCount,
}: {
  filterBar?: ReactNode;
  dashboard?: ReactNode;
  groups?: readonly { key: string; label: string; entries: readonly TodayReviewEntry[] }[];
  /** Entries before filtering. */
  totalCount?: number;
  entries: readonly TodayReviewEntry[];
  onStart: (ids: string[]) => void;
  onBank: () => void;
  limit?: number;
  busy?: boolean;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const startCount = Math.min(entries.length, limit, maxSessionQuestions);
  const hasEntries = !loading && entries.length > 0;
  const filtered = totalCount !== undefined && totalCount !== entries.length;
  const loadFailed = !!error && !!onRetry;
  const pick = usePicked(maxSessionQuestions);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  function renderItem({ question, kind, reason, tags }: TodayReviewEntry) {
    const action = kind === 'new' ? '풀기' : '다시 풀기';
    return (
      <li key={question.id} className="study-review-entry">
        <div>
          <div className="study-question-meta"><span>{question.category}</span></div>
          <h2>{question.topic}</h2>
          <p lang={question.language}>{question.prompt}</p>
          <div className="study-today-reasons">
            <span>추천 이유</span>
            <strong>{reason}</strong>
          </div>
          {tags && tags.length > 0 && <div className="review-row-tags">{tags.map(({ text, tone }) => <span key={text} className={tone}>{text}</span>)}</div>}
          <label className="review-pick">
            <input type="checkbox" checked={pick.has(question.id)} disabled={!pick.has(question.id) && pick.full} onChange={() => pick.toggle(question.id)} />
            골라서 풀기<span className="study-visually-hidden">: {question.topic}</span>
          </label>
        </div>
        <button
          className="study-button study-button-secondary"
          type="button"
          onClick={() => onStart([question.id])}
          aria-label={`${question.topic} ${action}`}
          disabled={busy || loadFailed}
        >
          {action}
        </button>
      </li>
    );
  }

  return (
    <section className="study-review study-today" aria-labelledby="study-today-heading">
      <div className="study-today-heading">
        <h1 id="study-today-heading" tabIndex={-1} ref={heading}>오늘 복습</h1>
        {hasEntries && (
          <div className="study-today-heading-info">
            <p>{filtered ? `필터된 ${entries.length}문항` : `${entries.length}문항 추천`}{startCount < entries.length && ` · 한 번에 최대 ${startCount}문항`}</p>
            <button
              className="study-button"
              type="button"
              onClick={() => onStart(entries.slice(0, startCount).map(({ question }) => question.id))}
              disabled={busy || loadFailed || startCount < 1}
            >
              오늘 복습 시작 <span aria-hidden="true">→</span>
            </button>
          </div>
        )}
      </div>
      {!loading && (totalCount ?? 0) > 0 && dashboard}
      {!loading && (totalCount ?? 0) > 0 && filterBar}
      <StudyError message={error} />
      {loadFailed && (
        <button className="study-button study-button-secondary" type="button" onClick={onRetry} disabled={busy}>
          다시 시도
        </button>
      )}
      {loading && <p className="study-empty" role="status">추천 문항을 불러오는 중입니다.</p>}
      {!loading && !hasEntries && (
        <div className="study-empty">
          {!error && <p role="status">{filtered ? '필터에 맞는 문항이 없어요. 필터를 줄여 보세요.' : '오늘 추천할 문항이 없습니다.'}</p>}
          <div className="study-actions study-today-empty-actions">
            <button className="study-button study-button-secondary" type="button" onClick={onBank}>문제은행으로</button>
          </div>
        </div>
      )}
      {hasEntries && (groups && groups.length > 0 ? (
        <div className="review-groups">
          {groups.map((group) => (
            <details key={group.key} className="review-group" open>
              <summary><span className="review-group-title"><strong>{group.label}</strong> <span>{group.entries.length}문항</span></span></summary>
              <div className="review-group-actions">
                <button type="button" className="study-button study-button-secondary" disabled={busy || loadFailed} onClick={() => onStart(group.entries.slice(0, maxSessionQuestions).map(({ question }) => question.id))}>
                  이 묶음 풀기 <span aria-hidden="true">→</span>
                </button>
              </div>
              <ol className="study-review-list study-today-list" role="list" aria-label={`${group.label} 추천 문항`}>{group.entries.map(renderItem)}</ol>
            </details>
          ))}
        </div>
      ) : (
        <ol className="study-review-list study-today-list" role="list" aria-label="오늘의 추천 문항">
          {entries.map(renderItem)}
        </ol>
      ))}
      <SelectBar count={pick.picked.length} max={maxSessionQuestions} busy={busy || loadFailed} onClear={pick.clear} onStart={() => { onStart(pick.picked); pick.clear(); }} />
    </section>
  );
}
