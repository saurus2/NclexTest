import { useEffect, useRef } from 'react';
import { maxSessionQuestions } from '../domain/study';
import type { TodayReviewReason } from '../domain/today-review';
import { StudyError } from './study-views';
import type { BankQuestionSummary } from './study-views';

export interface TodayReviewEntry {
  question: BankQuestionSummary;
  kind: TodayReviewReason['kind'];
  reason: string;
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
}: {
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
  const loadFailed = !!error && !!onRetry;

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <section className="study-review study-today" aria-labelledby="study-today-heading">
      <div className="study-today-heading">
        <h1 id="study-today-heading" tabIndex={-1} ref={heading}>오늘 복습</h1>
        {hasEntries && (
          <div className="study-today-heading-info">
            <p>{entries.length}문항 추천{startCount < entries.length && ` · 한 번에 최대 ${startCount}문항`}</p>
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
      <StudyError message={error} />
      {loadFailed && (
        <button className="study-button study-button-secondary" type="button" onClick={onRetry} disabled={busy}>
          다시 시도
        </button>
      )}
      {loading && <p className="study-empty" role="status">추천 문항을 불러오는 중입니다.</p>}
      {!loading && !hasEntries && (
        <div className="study-empty">
          {!error && <p role="status">오늘 추천할 문항이 없습니다.</p>}
          <div className="study-actions study-today-empty-actions">
            <button className="study-button study-button-secondary" type="button" onClick={onBank}>문제은행으로</button>
          </div>
        </div>
      )}
      {hasEntries && (
        <ol className="study-review-list study-today-list" role="list" aria-label="오늘의 추천 문항">
          {entries.map(({ question, kind, reason }) => {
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
          })}
        </ol>
      )}
    </section>
  );
}
