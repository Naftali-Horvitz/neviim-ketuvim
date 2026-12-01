import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api/client.ts';

type Status =
  | { kind: 'loading' }
  | { kind: 'ready'; books: number; chapters: number }
  | { kind: 'api-unreachable'; detail: string }
  | { kind: 'database-unavailable' }
  | { kind: 'error'; detail: string };

async function checkBackend(): Promise<Status> {
  try {
    const health = await api.getHealth();
    if (health.database !== 'ok') return { kind: 'database-unavailable' };
    const stats = await api.getCatalogStats();
    return { kind: 'ready', books: stats.totalBooks, chapters: stats.totalChapters };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    // No JSON from our API at all (connection refused, or the dev proxy's bare 500/502).
    if (err instanceof ApiError && (err.code === 'NETWORK_ERROR' || err.code === 'HTTP_ERROR')) {
      return { kind: 'api-unreachable', detail };
    }
    return { kind: 'error', detail };
  }
}

/** Temporary diagnostic: shows whether the backend API and its database are reachable. */
export function BackendStatus() {
  const [status, setStatus] = useState<Status>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    void checkBackend().then((s) => {
      if (active) setStatus(s);
    });
    return () => {
      active = false;
    };
  }, []);

  switch (status.kind) {
    case 'loading':
      return (
        <p className="backend-status" role="status">
          בודק חיבור לשרת…
        </p>
      );
    case 'ready':
      return (
        <p className="backend-status backend-status--ok" role="status">
          השרת ומסד הנתונים מחוברים · {status.books} ספרים · {status.chapters} פרקים
        </p>
      );
    case 'api-unreachable':
      return (
        <div className="backend-status backend-status--error" role="alert">
          <strong>לא ניתן להתחבר לשרת.</strong> יש להפעיל את ה-backend (<code>npm run dev</code>{' '}
          בתיקייה הראשית).
          <div className="backend-status__detail" dir="ltr">
            {status.detail}
          </div>
        </div>
      );
    case 'database-unavailable':
      return (
        <div className="backend-status backend-status--error" role="alert">
          <strong>השרת פועל, אך מסד הנתונים אינו זמין.</strong> יש לבדוק את{' '}
          <code>DATABASE_URL</code> בקובץ <code>apps/backend/.env</code>.
        </div>
      );
    case 'error':
      return (
        <div className="backend-status backend-status--error" role="alert">
          <strong>לא ניתן לטעון נתונים מהשרת.</strong>
          <div className="backend-status__detail" dir="ltr">
            {status.detail}
          </div>
        </div>
      );
  }
}
