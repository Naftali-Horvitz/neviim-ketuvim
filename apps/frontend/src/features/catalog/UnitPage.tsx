import type { ContentUnit, ContentUnitWithAncestors } from '@learning-tracker/shared';
import { useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { Chips, SearchField } from '../../components/Controls.tsx';
import { BackHeader } from '../../components/Headers.tsx';
import { BookTile, RowLink } from '../../components/Rows.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api, ApiError } from '../../lib/api/client.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useSession } from '../../lib/auth/session.ts';
import { countUnits } from '../../lib/learning.ts';
import { NotFoundPage } from '../common/NotFoundPage.tsx';
import { readingPath, type ReaderState } from '../reading/paths.ts';
import { ReadLink } from '../reading/ReadLink.tsx';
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

/**
 * One unit of the catalog: a list of books, or a book with its chapters. In reading mode
 * (`reading`, docs/design/reading-screen.md section 3.2) every cell is a link: a unit with children
 * opens its own division, and the last level opens the reading screen.
 */
export function UnitPage({ reading = false }: { reading?: boolean }) {
  const id = Number(useParams().unitId);
  const { token } = useSession();
  const back = (useLocation().state as ReaderState)?.back;
  const valid = Number.isInteger(id) && id > 0;
  const view = useApiData(valid ? `unit:${id}` : null, () => loadUnit(id));

  if (!valid || (view.error instanceof ApiError && view.error.status === 404)) {
    return <NotFoundPage />;
  }
  if (view.status === 'error') return <ErrorState error={view.error} onRetry={view.reload} />;
  if (!view.data) return <LoadingState />;
  const { unit, children, shelf, topics } = view.data;
  const parent = unit.ancestors.at(-1);
  const parentPath = parent ? `/catalog/${parent.id}` : '/catalog';
  if (reading) {
    return (
      <div className="page page--fill" key={`read-${unit.id}`}>
        <BackHeader
          title={`לימוד: ${unit.titleHe}`}
          subtitle="בחרו מקום ללימוד"
          backTo={back ?? parentPath}
        />
        {shelf.length > 0 ? (
          <Shelf groups={shelf} reading />
        ) : (
          <BookUnits book={unit} units={children} topics={topics} reading />
        )}
      </div>
    );
  }
  return (
    <div className="page page--fill" key={unit.id}>
      <BackHeader
        title={unit.titleHe}
        subtitle={
          unit.ancestors.map((a) => a.titleHe).join(' › ') ||
          countUnits(unit.leafCount, unit.leafType)
        }
        backTo={parentPath}
        actions={token && unit.readable ? <ReadLink unit={unit} /> : undefined}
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

function Shelf({ groups, reading = false }: { groups: ShelfGroup[]; reading?: boolean }) {
  const { token } = useSession();
  const { pathname } = useLocation();
  const [text, setText] = useState('');
  const [groupId, setGroupId] = useState<number | null>(null);
  const query = text.trim();
  const books = groups.flatMap((group, index) =>
    groupId === null || group.id === groupId
      ? group.books
          .filter((b) => b.titleHe.includes(query) && (!reading || b.readable))
          .map((book) => ({ book, group, index }))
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
          {books.map(({ book, group, index }) => {
            const row = (
              <RowLink
                key={book.id}
                to={reading ? readingPath(book.id) : `/catalog/${book.id}`}
                state={reading ? ({ back: pathname } satisfies ReaderState) : undefined}
                lead={<BookTile index={index} />}
                title={book.titleHe}
                subtitle={`${groups.length > 1 ? `${group.title} · ` : ''}${countUnits(book.leafCount, book.leafType)}`}
              />
            );
            // Outside reading mode, a readable book has the book icon next to its row.
            return !reading && token && book.readable ? (
              <div key={book.id} className="row-action">
                {row}
                <ReadLink unit={book} />
              </div>
            ) : (
              row
            );
          })}
        </div>
      )}
    </>
  );
}
