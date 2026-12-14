import type { ContentUnit, ContentUnitWithAncestors, UnitProgress } from '@learning-tracker/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Chips, SearchField } from '../../components/Controls.tsx';
import { BackHeader } from '../../components/Headers.tsx';
import { Icon } from '../../components/Icon.tsx';
import { BookTile, RowLink } from '../../components/Rows.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api, ApiError } from '../../lib/api/client.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useSession } from '../../lib/auth/session.ts';
import { countUnits } from '../../lib/learning.ts';
import { NotFoundPage } from '../common/NotFoundPage.tsx';
import './catalog.css';
import { NewTrackLink } from './NewTrackLink.tsx';
import { loadShelf, type ShelfGroup } from './shelf.ts';

type UnitView = { unit: ContentUnitWithAncestors; children: ContentUnit[]; shelf: ShelfGroup[] };

async function loadUnit(id: number): Promise<UnitView> {
  const [unit, children] = await Promise.all([api.getUnit(id), api.getChildren(id)]);
  const isBook = children.every((c) => c.isLeaf);
  return { unit, children, shelf: isBook ? [] : await loadShelf(unit, children) };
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
  const { unit, children, shelf } = view.data;
  const parent = unit.ancestors.at(-1);
  return (
    <div className="page" key={unit.id}>
      <BackHeader
        title={unit.titleHe}
        subtitle={unit.ancestors.map((a) => a.titleHe).join(' › ') || countUnits(unit.leafCount)}
        backTo={parent ? `/catalog/${parent.id}` : '/catalog'}
      />
      {shelf.length > 0 ? <Shelf groups={shelf} /> : <Chapters unit={unit} chapters={children} />}
      <NewTrackLink unitId={unit.id}>מסלול חדש מ{unit.titleHe}</NewTrackLink>
    </div>
  );
}

function Shelf({ groups }: { groups: ShelfGroup[] }) {
  const [text, setText] = useState('');
  const [groupId, setGroupId] = useState<number | null>(null);
  const query = text.trim();
  const books = groups.flatMap((group, index) =>
    groupId === null || group.unit.id === groupId
      ? group.books
          .filter((b) => b.titleHe.includes(query))
          .map((book) => ({ book, group: group.unit, index }))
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
            ...groups.map((g) => ({ value: g.unit.id, label: g.unit.titleHe })),
          ]}
        />
      )}
      {books.length === 0 ? (
        <p className="hint" role="status">
          לא נמצאו ספרים.
        </p>
      ) : (
        <div className="card list shelf">
          {books.map(({ book, group, index }) => (
            <RowLink
              key={book.id}
              to={`/catalog/${book.id}`}
              lead={<BookTile index={index} />}
              title={book.titleHe}
              subtitle={`${groups.length > 1 ? `${group.titleHe} · ` : ''}${countUnits(book.leafCount)}`}
            />
          ))}
        </div>
      )}
    </>
  );
}

function Chapters({ unit, chapters }: { unit: ContentUnit; chapters: ContentUnit[] }) {
  const { token } = useSession();
  const progress = useApiData(token ? `unit-progress:${unit.id}` : null, () =>
    api.getUnitProgress(token!, unit.id),
  );
  const tracks: UnitProgress[] = progress.data ?? [];
  const learned = new Set(tracks.flatMap((t) => t.completedUnitIds));
  return (
    <>
      <section className="card row">
        <BookTile />
        <span className="row__text">
          <span className="row__title">{unit.titleHe}</span>
          <span className="row__subtitle">{countUnits(unit.leafCount)}</span>
        </span>
      </section>
      {tracks.map((t) => (
        <Link key={t.trackId} to={`/tracks/${t.trackId}`} className="in-track">
          <Icon name="check" size={20} />
          <span>
            במסלול שלך ״{t.title}״ · {t.completedCount} מתוך {t.leafCount} נלמדו
          </span>
        </Link>
      ))}
      <h2 className="section-title">פרקים</h2>
      <ul className="chapters">
        {chapters.map((c) => (
          <li
            key={c.id}
            className={learned.has(c.id) ? 'chapters__cell chapters__cell--done' : 'chapters__cell'}
          >
            {c.labelHe ?? c.titleHe}
            {learned.has(c.id) && <span className="visually-hidden"> נלמד</span>}
          </li>
        ))}
      </ul>
    </>
  );
}
