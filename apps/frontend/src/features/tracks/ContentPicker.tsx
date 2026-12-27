import type { ContentUnit } from '@learning-tracker/shared';
import { useState } from 'react';
import { Chips, SearchField, Segmented } from '../../components/Controls.tsx';
import { Icon } from '../../components/Icon.tsx';
import { BookTile } from '../../components/Rows.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useToken } from '../../lib/auth/session.ts';
import { commonType, countUnits, gridClass, unitNouns } from '../../lib/learning.ts';
import { loadBookUnits, type ShelfGroup } from '../catalog/shelf.ts';
import '../catalog/catalog.css';
import { partsOf, wholeBook, type BookChoice, type Selection } from './selection.ts';

type ContentPickerProps = {
  library: ShelfGroup[];
  selection: Selection;
  onChange: (selection: Selection) => void;
};

type Collection = { id: number; title: string; groups: ShelfGroup[] };

/** The collections of the library, in order, each with its groups of books. */
function collectionsOf(library: ShelfGroup[]): Collection[] {
  const collections = new Map<number, Collection>();
  for (const group of library) {
    const { id, title } = group.collection;
    const collection = collections.get(id) ?? { id, title, groups: [] };
    collection.groups.push(group);
    collections.set(id, collection);
  }
  return [...collections.values()];
}

/** What was chosen of a book, in a few words: `כל הספר`, `פרקים א׳–ה׳, ט׳`. */
function choiceText(book: ContentUnit, choice: BookChoice | undefined): string {
  if (!choice) return countUnits(book.leafCount, book.leafType);
  if (choice.whole) return `כל הספר · ${countUnits(book.leafCount, book.leafType)}`;
  return `${choice.label} · ${countUnits(choice.count, choice.leafType)}`;
}

/**
 * Choosing the content of a track, as in the catalog: a collection, then its books. A book is
 * chosen whole, or with some of its units (any of them, not only one range).
 */
export function ContentPicker({ library, selection, onChange }: ContentPickerProps) {
  const collections = collectionsOf(library);
  const [text, setText] = useState('');
  const [collectionId, setCollectionId] = useState<number | null>(
    collections.length === 1 ? collections[0]!.id : null,
  );
  const [groupId, setGroupId] = useState<number | null>(null);
  const [openBook, setOpenBook] = useState<ContentUnit | null>(null);
  const query = text.trim();
  const collection = collections.find((c) => c.id === collectionId);

  const set = (bookId: number, choice: BookChoice | null) => {
    const next = new Map(selection);
    if (choice) next.set(bookId, choice);
    else next.delete(bookId);
    onChange(next);
  };

  // Searching looks in every collection; otherwise the open collection, or the list of collections.
  const books = query
    ? library.flatMap((g) => g.books).filter((b) => b.titleHe.includes(query))
    : collection
      ? collection.groups
          .filter((g) => groupId === null || g.id === groupId)
          .flatMap((g) => g.books)
      : null;

  const allChosen = books !== null && books.length > 0 && books.every((b) => selection.has(b.id));
  const chooseAll = () => {
    const next = new Map(selection);
    for (const book of books ?? []) {
      if (allChosen) next.delete(book.id);
      else next.set(book.id, wholeBook(book));
    }
    onChange(next);
  };

  return (
    <>
      <SearchField value={text} onChange={setText} />
      {!query && collection && (
        <>
          {collections.length > 1 && (
            <button
              type="button"
              className="button button--quiet button--small picker__back"
              onClick={() => {
                setCollectionId(null);
                setGroupId(null);
              }}
            >
              <Icon name="chevronStart" size={18} />
              כל האוספים
            </button>
          )}
          <h2 className="section-title">{collection.title}</h2>
          {collection.groups.length > 1 && (
            <Chips
              label="סינון לפי חלק"
              value={groupId}
              onChange={setGroupId}
              options={[
                { value: null, label: 'הכל' },
                ...collection.groups.map((g) => ({ value: g.id, label: g.title })),
              ]}
            />
          )}
        </>
      )}
      {books === null ? (
        <ul className="card list">
          {collections.map((c, i) => {
            const all = c.groups.flatMap((g) => g.books);
            const chosen = all.filter((b) => selection.has(b.id)).length;
            return (
              <li key={c.id}>
                <button type="button" className="row" onClick={() => setCollectionId(c.id)}>
                  <BookTile index={i} />
                  <span className="row__text">
                    <span className="row__title">{c.title}</span>
                    <span className="row__subtitle">
                      {all.length === 1 ? 'ספר אחד' : `${all.length} ספרים`}
                      {chosen > 0 && ` · נבחרו ${chosen}`}
                    </span>
                  </span>
                  <span className="row__arrow">
                    <Icon name="chevronEnd" size={20} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          {books.length === 0 ? (
            <p className="hint" role="status">
              לא נמצאו ספרים.
            </p>
          ) : (
            !query &&
            books.length > 1 && (
              <button
                type="button"
                className="button button--outline button--small picker__all"
                onClick={chooseAll}
              >
                <Icon name="check" size={18} strokeWidth={2.6} />
                {allChosen ? 'ביטול הבחירה בכל הספרים המוצגים' : 'בחירת כל הספרים המוצגים'}
              </button>
            )
          )}
          <ul className="card list">
            {books.map((book) => {
              const choice = selection.get(book.id);
              return (
                <li key={book.id} className={choice ? 'pick pick--on' : 'pick'}>
                  <button
                    type="button"
                    className="row pick__open"
                    aria-label={`${book.titleHe}: ${choiceText(book, choice)}`}
                    onClick={() => setOpenBook(book)}
                  >
                    <span className={choice ? 'pick__mark pick__mark--on' : 'pick__mark'}>
                      {choice && <Icon name="check" size={16} strokeWidth={3} />}
                    </span>
                    <span className="row__text">
                      <span className="row__title">{book.titleHe}</span>
                      <span className="row__subtitle">{choiceText(book, choice)}</span>
                    </span>
                    <span className="row__arrow">
                      <Icon name="chevronEnd" size={20} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Sheet open={openBook !== null} onClose={() => setOpenBook(null)} label="בחירה מהספר">
        {openBook && (
          <BookForm
            key={openBook.id}
            book={openBook}
            choice={selection.get(openBook.id)}
            onSave={(choice) => {
              set(openBook.id, choice);
              setOpenBook(null);
            }}
          />
        )}
      </Sheet>
    </>
  );
}

type BookFormProps = {
  book: ContentUnit;
  choice: BookChoice | undefined;
  /** The new choice; null removes the book from the selection. */
  onSave: (choice: BookChoice | null) => void;
};

/** One book: all of it, or the parts chosen in its grid (any of them). */
function BookForm({ book, choice, onSave }: BookFormProps) {
  const [mode, setMode] = useState<'whole' | 'parts'>(choice && !choice.whole ? 'parts' : 'whole');
  const [chosen, setChosen] = useState<ReadonlySet<number>>(
    () => new Set(choice && !choice.whole ? choice.unitIds : []),
  );
  const hasParts = !book.isLeaf && book.leafCount > 1;
  return (
    <div className="sheet-form">
      <h2 className="sheet__title">{book.titleHe}</h2>
      {hasParts && (
        <Segmented
          label="מה לומדים מהספר"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'whole', label: 'ספר שלם' },
            { value: 'parts', label: 'חלקים נבחרים' },
          ]}
        />
      )}
      {mode === 'parts' && hasParts ? (
        <PartsGrid book={book} chosen={chosen} onChange={setChosen} onSave={onSave} />
      ) : (
        <>
          <p className="hint">{countUnits(book.leafCount, book.leafType)}</p>
          <button
            type="button"
            className="button button--primary button--block"
            onClick={() => onSave(wholeBook(book))}
          >
            בחירת הספר כולו
          </button>
        </>
      )}
      {choice && (
        <button
          type="button"
          className="button button--quiet button--block"
          onClick={() => onSave(null)}
        >
          הסרת הספר מהבחירה
        </button>
      )}
    </div>
  );
}

type PartsGridProps = {
  book: ContentUnit;
  chosen: ReadonlySet<number>;
  onChange: (chosen: ReadonlySet<number>) => void;
  onSave: (choice: BookChoice | null) => void;
};

/** The units of a book as a grid: each tap adds or removes one; a range adds many at once. */
function PartsGrid({ book, chosen, onChange, onSave }: PartsGridProps) {
  const token = useToken();
  const units = useApiData(`children:${book.id}`, () => loadBookUnits(token, book));
  const [range, setRange] = useState({ from: 0, to: 0 });
  if (units.status === 'error') return <ErrorState error={units.error} onRetry={units.reload} />;
  if (!units.data) return <LoadingState rows={1} />;

  const all = units.data;
  const noun = unitNouns(commonType(all.map((u) => u.unitType)));
  const picked = all.filter((u) => chosen.has(u.id));
  const toggle = (id: number) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    onChange(next);
  };
  const addRange = () => {
    const next = new Set(chosen);
    const [from, to] = [Math.min(range.from, range.to), Math.max(range.from, range.to)];
    for (const unit of all.slice(from, to + 1)) next.add(unit.id);
    onChange(next);
  };
  const options = all.map((u, i) => (
    <option key={u.id} value={i}>
      {u.labelHe ?? u.titleHe}
    </option>
  ));
  const counted = picked.reduce((sum, u) => sum + u.leafCount, 0);

  return (
    <>
      <div className="range">
        <label className="field">
          מ{noun.singular}
          <select
            className="input"
            value={range.from}
            onChange={(e) => setRange({ ...range, from: Number(e.target.value) })}
          >
            {options}
          </select>
        </label>
        <label className="field">
          עד {noun.singular}
          <select
            className="input"
            value={range.to}
            onChange={(e) => setRange({ ...range, to: Number(e.target.value) })}
          >
            {options}
          </select>
        </label>
        <button type="button" className="button button--outline button--small" onClick={addRange}>
          הוספת הטווח
        </button>
      </div>
      <div className="parts__head">
        <span className="hint">
          {picked.length === 0
            ? `לחצו על ה${noun.plural} שתרצו ללמוד`
            : `נבחרו ${picked.length} ${picked.length === 1 ? noun.singular : noun.plural}`}
        </span>
        <button
          type="button"
          className="button button--quiet button--small"
          onClick={() =>
            onChange(new Set(picked.length === all.length ? [] : all.map((u) => u.id)))
          }
        >
          {picked.length === all.length ? 'ניקוי' : 'בחירת הכל'}
        </button>
      </div>
      <ul className={`${gridClass(all)} parts`}>
        {all.map((u) => (
          <li key={u.id}>
            <button
              type="button"
              className={chosen.has(u.id) ? 'chapters__cell parts__cell--on' : 'chapters__cell'}
              aria-pressed={chosen.has(u.id)}
              aria-label={u.titleHe}
              onClick={() => toggle(u.id)}
            >
              {u.labelHe ?? u.titleHe}
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="button button--primary button--block"
        disabled={picked.length === 0}
        onClick={() => onSave(picked.length === all.length ? wholeBook(book) : partsOf(picked))}
      >
        {picked.length === 0 ? 'בחירת חלקים' : `בחירת ${countUnits(counted, book.leafType)}`}
      </button>
    </>
  );
}
