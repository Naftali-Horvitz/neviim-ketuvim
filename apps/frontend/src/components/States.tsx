import type { ReactNode } from 'react';
import { ApiError } from '../lib/api/client.ts';
import { BooksArt } from './BooksArt.tsx';
import { Icon } from './Icon.tsx';

/** Placeholder blocks shown while a screen loads. */
export function LoadingState({ rows = 3 }: { rows?: number }) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <span className="visually-hidden">טוען…</span>
      <span className="skeleton skeleton--hero" />
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="skeleton" />
      ))}
    </div>
  );
}

type ErrorStateProps = { error: Error | undefined; onRetry: () => void };

/** Shown when data could not be loaded: no connection, or a problem on the server. */
export function ErrorState({ error, onRetry }: ErrorStateProps) {
  const offline = error instanceof ApiError && error.code === 'NETWORK_ERROR';
  return (
    <div className="state" role="alert">
      <span className="state__icon state__icon--danger">
        <Icon name={offline ? 'offline' : 'info'} size={34} />
      </span>
      <h2 className="state__title">{offline ? 'אין חיבור' : 'לא הצלחנו לטעון'}</h2>
      <p className="state__text">
        {offline ? 'בדקו את החיבור לאינטרנט ונסו שוב.' : 'משהו השתבש אצלנו. נסו שוב בעוד רגע.'}
      </p>
      <button type="button" className="button button--primary" onClick={onRetry}>
        <Icon name="refresh" size={20} />
        ניסיון חוזר
      </button>
    </div>
  );
}

type EmptyStateProps = { title: string; text?: ReactNode; action?: ReactNode };

/** Shown when there is nothing to show yet. */
export function EmptyState({ title, text, action }: EmptyStateProps) {
  return (
    <div className="state">
      <BooksArt width={230} />
      <h2 className="state__title">{title}</h2>
      {text && <p className="state__text">{text}</p>}
      {action}
    </div>
  );
}
