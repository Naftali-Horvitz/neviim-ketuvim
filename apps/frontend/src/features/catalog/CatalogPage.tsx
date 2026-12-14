import { useEffect, useState } from 'react';
import { SearchField } from '../../components/Controls.tsx';
import { PageHeader } from '../../components/Headers.tsx';
import { BookTile, RowLink } from '../../components/Rows.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api } from '../../lib/api/client.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useSession } from '../../lib/auth/session.ts';
import { countUnits } from '../../lib/learning.ts';
import { TemplateList } from '../tracks/TemplateList.tsx';

const SEARCH_DELAY_MS = 250;

/** The open catalog: collections, ready-made plans and search over all titles. */
export function CatalogPage() {
  const [text, setText] = useState('');
  const query = useDelayed(text.trim(), SEARCH_DELAY_MS);

  return (
    <div className="page">
      <PageHeader title="קטלוג ספרים" icon="book" />
      <SearchField value={text} onChange={setText} />
      {query ? <SearchResults query={query} /> : <Collections />}
    </div>
  );
}

function Collections() {
  const { token } = useSession();
  const collections = useApiData('collections', () => api.getCollections());
  if (collections.status === 'error')
    return <ErrorState error={collections.error} onRetry={collections.reload} />;
  if (!collections.data) return <LoadingState />;
  return (
    <>
      <h2 className="section-title">אוספים</h2>
      <div className="card list">
        {collections.data.map((c, i) => (
          <RowLink
            key={c.id}
            to={`/catalog/${c.id}`}
            lead={<BookTile index={i} />}
            title={c.titleHe}
            subtitle={countUnits(c.leafCount)}
          />
        ))}
      </div>
      {token && (
        <>
          <h2 className="section-title">תבניות מוכנות</h2>
          <TemplateList />
        </>
      )}
      <p className="hint">הקטלוג משותף לכל המשתמשים. מסלול שתיצרו ממנו יהיה אישי שלכם.</p>
    </>
  );
}

function SearchResults({ query }: { query: string }) {
  const results = useApiData(`search:${query}`, () => api.searchCatalog(query));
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
          to={`/catalog/${unit.id}`}
          lead={<BookTile />}
          title={unit.titleHe}
          subtitle={[...unit.ancestors.map((a) => a.titleHe), countUnits(unit.leafCount)].join(
            ' · ',
          )}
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
