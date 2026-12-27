import { BookTile, RowLink } from '../../components/Rows.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { myBooksData } from '../../lib/api/tabData.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useToken } from '../../lib/auth/session.ts';
import { countUnits } from '../../lib/learning.ts';

/** The user's private books; nothing when there are none (the page has the "new book" button). */
export function MyBookList() {
  const token = useToken();
  const booksQuery = myBooksData(token);
  const books = useApiData(booksQuery.key, booksQuery.load);
  if (books.status === 'error') return <ErrorState error={books.error} onRetry={books.reload} />;
  if (!books.data) return <LoadingState rows={1} />;
  if (books.data.length === 0) return null;
  return (
    <>
      <h2 className="section-title">הספרים שלי</h2>
      <div className="card list">
        {books.data.map((book, i) => (
          <RowLink
            key={book.id}
            to={`/catalog/my-books/${book.id}`}
            lead={<BookTile index={i + 2} />}
            title={book.titleHe}
            subtitle={countUnits(book.leafCount, book.leafType)}
          />
        ))}
      </div>
    </>
  );
}
