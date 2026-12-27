import type { ContentUnit } from '@learning-tracker/shared';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { SearchField } from '../../components/Controls.tsx';
import { PageHeader } from '../../components/Headers.tsx';
import { Icon } from '../../components/Icon.tsx';
import { BookTile, RowLink } from '../../components/Rows.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api } from '../../lib/api/client.ts';
import { collectionsData, myBooksData, templatesData } from '../../lib/api/tabData.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useSession } from '../../lib/auth/session.ts';
import { countUnits } from '../../lib/learning.ts';
import { MyBookList } from '../books/MyBookList.tsx';
import { TemplateList } from '../tracks/TemplateList.tsx';

const SEARCH_DELAY_MS = 250;

/** The open catalog: the user's books, ready-made plans, collections and search over all titles. */
export function CatalogPage() {
  const { token } = useSession();
  const [text, setText] = useState('');
  const query = useDelayed(text.trim(), SEARCH_DELAY_MS);

  return (
    <div className="page">
      <PageHeader
        title="קטלוג ספרים"
        icon="book"
        actions={
          token && (
            <Link to="/catalog/my-books/new" className="button button--outline button--small">
              <Icon name="plus" size={18} strokeWidth={2.6} />
              ספר חדש
            </Link>
          )
        }
      />
      <SearchField value={text} onChange={setText} />
      {query ? <SearchResults query={query} /> : <Collections />}
    </div>
  );
}

function Collections() {
  const { token } = useSession();
  const { key, load } = collectionsData();
  const collections = useApiData(key, load);
  // The lists below are loaded at the same time, and the page shows when all of them arrived, so
  // none of them pushes the content down as it comes. Their own errors show in their place.
  const myBooksQuery = myBooksData(token ?? '');
  const books = useApiData(token ? myBooksQuery.key : null, myBooksQuery.load);
  const templatesQuery = templatesData();
  const templates = useApiData(token ? templatesQuery.key : null, templatesQuery.load);
  const pending = (list: { status: string; data?: unknown }) =>
    !list.data && list.status !== 'error';
  if (collections.status === 'error')
    return <ErrorState error={collections.error} onRetry={collections.reload} />;
  if (!collections.data || (token && (pending(books) || pending(templates))))
    return <LoadingState />;
  return (
    <>
      {token && (
        <>
          <MyBookList />
          <h2 className="section-title">תבניות מוכנות</h2>
          <TemplateList />
        </>
      )}
      <h2 className="section-title">אוספים</h2>
      <div className="card list">
        {collections.data.map((c, i) => (
          <RowLink
            key={c.id}
            to={`/catalog/${c.id}`}
            lead={<BookTile index={i} />}
            title={c.titleHe}
            subtitle={countUnits(c.leafCount, c.leafType)}
          />
        ))}
      </div>
      <p className="hint">
        האוספים משותפים לכל המשתמשים. הספרים שתוסיפו והמסלולים שתיצרו אישיים שלכם.
      </p>
    </>
  );
}

type SearchResult = ContentUnit & { path: string[] };

/** The user's own books whose title matches, then the results from the shared catalog. */
async function search(query: string, token: string | null): Promise<SearchResult[]> {
  const [myBooks, units] = await Promise.all([
    token ? api.getMyBooks(token) : [],
    api.searchCatalog(query),
  ]);
  return [
    ...myBooks
      .filter((b) => b.titleHe.includes(query))
      .map((b) => ({ ...b, path: ['הספרים שלי'] })),
    ...units.map((u) => ({ ...u, path: u.ancestors.map((a) => a.titleHe) })),
  ];
}

function SearchResults({ query }: { query: string }) {
  const { token } = useSession();
  const results = useApiData(`search:${query}`, () => search(query, token));
  if (results.status === 'error')
    return <ErrorState error={results.error} onRetry={results.reload} />;
  if (!results.data) return <LoadingState rows={2} />;
  if (results.data.length === 0) {
    return (
      <p className="hint" role="status">
        לא נמצאו תוצאות עבור ״{query}״.
      </p>
    );
  }
  return (
    <div className="card list">
      {results.data.map((unit) => (
        <RowLink
          key={unit.id}
          to={unit.catalogKey === null ? `/catalog/my-books/${unit.id}` : `/catalog/${unit.id}`}
          lead={<BookTile />}
          title={unit.titleHe}
          subtitle={[...unit.path, countUnits(unit.leafCount, unit.leafType)].join(' · ')}
        />
      ))}
    </div>
  );
}

/** `value`, once it has stopped changing for `ms`. */
function useDelayed(value: string, ms: number): string {
  const [delayed, setDelayed] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDelayed(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return delayed;
}
