import { useState } from 'react';
import { useParams } from 'react-router';
import { BackHeader } from '../../components/Headers.tsx';
import { Icon } from '../../components/Icon.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api, ApiError } from '../../lib/api/client.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useToken } from '../../lib/auth/session.ts';
import { BookUnits } from '../catalog/BookUnits.tsx';
import { NewTrackLink } from '../catalog/NewTrackLink.tsx';
import { NotFoundPage } from '../common/NotFoundPage.tsx';
import { BookMenu } from './BookMenu.tsx';

/** One of the user's private books, with its units. */
export function MyBookPage() {
  const token = useToken();
  const id = Number(useParams().bookId);
  const valid = Number.isInteger(id) && id > 0;
  const [menuOpen, setMenuOpen] = useState(false);
  const data = useApiData(valid ? `my-book:${id}` : null, () =>
    Promise.all([api.getMyBook(token, id), api.getMyBookUnits(token, id)]),
  );

  if (!valid || (data.error instanceof ApiError && data.error.status === 404)) {
    return <NotFoundPage />;
  }
  if (data.status === 'error') return <ErrorState error={data.error} onRetry={data.reload} />;
  if (!data.data) return <LoadingState />;
  const [book, units] = data.data;
  return (
    <div className="page" key={book.id}>
      <BackHeader
        title={book.titleHe}
        subtitle="הספרים שלי"
        backTo="/catalog"
        actions={
          <button
            type="button"
            className="icon-button"
            aria-label="אפשרויות ספר"
            onClick={() => setMenuOpen(true)}
          >
            <Icon name="more" size={24} />
          </button>
        }
      />
      <BookUnits key={book.leafCount} book={book} units={units} />
      <NewTrackLink unitId={book.id}>מסלול חדש מהספר</NewTrackLink>
      <BookMenu
        book={book}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onChanged={data.reload}
      />
    </div>
  );
}
