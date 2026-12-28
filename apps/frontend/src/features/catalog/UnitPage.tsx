import type { ContentUnit, ContentUnitWithAncestors } from '@learning-tracker/shared';
import { useState } from 'react';
import { useParams } from 'react-router';
import { Chips, SearchField } from '../../components/Controls.tsx';
import { BackHeader } from '../../components/Headers.tsx';
import { BookTile, RowLink } from '../../components/Rows.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api, ApiError } from '../../lib/api/client.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { countUnits } from '../../lib/learning.ts';
import { NotFoundPage } from '../common/NotFoundPage.tsx';
import { BookUnits } from './BookUnits.tsx';
import './catalog.css';
import { NewTrackLink } from './NewTrackLink.tsx';
import { loadShelf, type ShelfGroup } from './shelf.ts';
import { topicRuns, type TopicRun } from './topics.ts';

type UnitView = {
  unit: ContentUnitWithAncestors;
  children: ContentUnit[];
  shelf: ShelfGroup[];
  topics: TopicRun[];
};

async function loadUnit(id: number): Promise<UnitView> {
  const [unit, children, topics] = await Promise.all([
    api.getUnit(id),
    api.getChildren(id),
    api.getTopics(id),
  ]);
  // A grid of numbered units (chapters, dafim, simanim) or of leaves; otherwise a list of books.
  const isBook = children.every((c) => c.isLeaf || c.number !== null);
  return {
    unit,
    children,
    shelf: isBook ? [] : await loadShelf(unit, children),
    topics: topicRuns(children, topics),
  };
}

/** One unit of the catalog: a list of books, or a book with its chapters. */
export function UnitPage() {
  const id = Number(useParams().unitId);
  const valid = Number.isInteger(id) && id > 0;
  const view = useApiData(valid ? `unit:${id}` : null, () => loadUnit(id));

  if (!valid || (view.error instanceof ApiError && view.error.status === 404)) {
    return <NotFoundPage />;
  }
  if (view.status === 'error') return <ErrorState error={view.error} onRetry={view.reload} />;
  if (!view.data) return <LoadingState />;
  const { unit, children, shelf, topics } = view.data;
  const parent = unit.ancestors.at(-1);
  return (
    <div className="page page--fill" key={unit.id}>
      <BackHeader
        title={unit.titleHe}
        subtitle={
          unit.ancestors.map((a) => a.titleHe).join(' › ') ||
          countUnits(unit.leafCount, unit.leafType)
        }
        backTo={parent ? `/catalog/${parent.id}` : '/catalog'}
      />
      {shelf.length > 0 ? (
        <Shelf groups={shelf} />
      ) : (
        <BookUnits book={unit} units={children} topics={topics} />
      )}
      <NewTrackLink unitId={unit.id}>מסלול חדש מ{unit.titleHe}</NewTrackLink>
    </div>
  );
}

function Shelf({ groups }: { groups: ShelfGroup[] }) {
  const [text, setText] = useState('');
  const [groupId, setGroupId] = useState<number | null>(null);
  const query = text.trim();
  const books = groups.flatMap((group, index) =>
    groupId === null || group.id === groupId
      ? group.books.filter((b) => b.titleHe.includes(query)).map((book) => ({ book, group, index }))
      : [],
  );
  return (
    <>
      <SearchField value={text} onChange={setText} />
      {groups.length > 1 && (
        <Chips
          label="סינון לפי חלק"
          value={groupId}
          onChange={setGroupId}
          options={[
            { value: null, label: 'הכל' },
            ...groups.map((g) => ({ value: g.id, label: g.title })),
          ]}
        />
      )}
      {books.length === 0 ? (
        <p className="hint" role="status">
          לא נמצאו ספרים.
        </p>
      ) : (
        <div className="card list shelf page__scroll">
          {books.map(({ book, group, index }) => (
            <RowLink
              key={book.id}
              to={`/catalog/${book.id}`}
              lead={<BookTile index={index} />}
              title={book.titleHe}
              subtitle={`${groups.length > 1 ? `${group.title} · ` : ''}${countUnits(book.leafCount, book.leafType)}`}
            />
          ))}
        </div>
      )}
    </>
  );
}
