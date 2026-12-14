import type { ContentUnit } from '@learning-tracker/shared';
import { useState } from 'react';
import { Chips, SearchField } from '../../components/Controls.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useToken } from '../../lib/auth/session.ts';
import { countUnits, unitNouns } from '../../lib/learning.ts';
import { loadBookUnits, type ShelfGroup } from '../catalog/shelf.ts';
import { rangeOf, wholeBook, type BookChoice, type Selection } from './selection.ts';

type ContentPickerProps = {
  library: ShelfGroup[];
  selection: Selection;
  onChange: (selection: Selection) => void;
};

/** Choosing the books of a track, each whole or as a range of its units. */
export function ContentPicker({ library, selection, onChange }: ContentPickerProps) {
  const [text, setText] = useState('');
  const [groupId, setGroupId] = useState<number | null>(null);
  const [rangeBook, setRangeBook] = useState<ContentUnit | null>(null);
  const query = text.trim();
  const books = library
    .filter((g) => groupId === null || g.id === groupId)
    .flatMap((g) => g.books)
    .filter((b) => b.titleHe.includes(query));

  const set = (bookId: number, choice: BookChoice | null) => {
    const next = new Map(selection);
    if (choice) next.set(bookId, choice);
    else next.delete(bookId);
    onChange(next);
  };

  return (
    <>
      <SearchField value={text} onChange={setText} />
      <Chips
        label="סינון לפי חלק"
        value={groupId}
        onChange={setGroupId}
        options={[
          { value: null, label: 'הכל' },
          ...library.map((g) => ({ value: g.id, label: g.title })),
        ]}
      />
      {books.length === 0 && (
        <p className="hint" role="status">
          לא נמצאו ספרים.
        </p>
      )}
      <ul className="card list">
        {books.map((book) => {
          const choice = selection.get(book.id);
          return (
            <li key={book.id} className={choice ? 'pick pick--on' : 'pick'}>
              <label className="pick__label">
                <input
                  type="checkbox"
                  checked={choice !== undefined}
                  onChange={(e) => set(book.id, e.target.checked ? wholeBook(book) : null)}
                />
                <span className="row__text">
                  <span className="row__title">{book.titleHe}</span>
                  <span className="row__subtitle">
                    {choice && !choice.whole
                      ? `${unitNouns(book.leafType).plural} ${choice.label} · ${countUnits(choice.count, book.leafType)}`
                      : countUnits(book.leafCount, book.leafType)}
                  </span>
                </span>
              </label>
              {!book.isLeaf && book.leafCount > 1 && (
                <button
                  type="button"
                  className="pick__range"
                  aria-label={`בחירת טווח ב${book.titleHe}`}
                  onClick={() => setRangeBook(book)}
                >
                  טווח
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <Sheet open={rangeBook !== null} onClose={() => setRangeBook(null)} label="בחירת טווח">
        {rangeBook && (
          <RangeForm
            key={rangeBook.id}
            book={rangeBook}
            choice={selection.get(rangeBook.id)}
            onSave={(choice) => {
              set(rangeBook.id, choice);
              setRangeBook(null);
            }}
          />
        )}
      </Sheet>
    </>
  );
}

type RangeFormProps = {
  book: ContentUnit;
  choice: BookChoice | undefined;
  onSave: (choice: BookChoice) => void;
};

function RangeForm({ book, choice, onSave }: RangeFormProps) {
  const token = useToken();
  const units = useApiData(`children:${book.id}`, () => loadBookUnits(token, book));
  const noun = unitNouns(book.leafType).singular;
  const [range, setRange] = useState<{ from: number; to: number } | null>(null);
  if (units.status === 'error') return <ErrorState error={units.error} onRetry={units.reload} />;
  if (!units.data) return <LoadingState rows={1} />;

  const all = units.data;
  const chosen = choice && !choice.whole ? choice.unitIds : null;
  const { from, to } = range ?? {
    from: chosen
      ? Math.max(
          0,
          all.findIndex((c) => c.id === chosen[0]),
        )
      : 0,
    to: chosen ? all.findIndex((c) => c.id === chosen.at(-1)) : all.length - 1,
  };
  const options = all.map((c, i) => (
    <option key={c.id} value={i}>
      {c.labelHe ?? c.titleHe}
    </option>
  ));
  return (
    <form
      className="sheet-form"
      onSubmit={(e) => {
        e.preventDefault();
        const whole = from === 0 && to === all.length - 1;
        onSave(whole ? wholeBook(book) : rangeOf(all.slice(from, to + 1)));
      }}
    >
      <h2 className="sheet__title">{book.titleHe}</h2>
      <div className="range">
        <label className="field">
          מ{noun}
          <select
            className="input"
            value={from}
            onChange={(e) => {
              const value = Number(e.target.value);
              setRange({ from: value, to: Math.max(value, to) });
            }}
          >
            {options}
          </select>
        </label>
        <label className="field">
          עד {noun}
          <select
            className="input"
            value={to}
            onChange={(e) => {
              const value = Number(e.target.value);
              setRange({ from: Math.min(from, value), to: value });
            }}
          >
            {options}
          </select>
        </label>
      </div>
      <button type="submit" className="button button--primary button--block">
        בחירת {countUnits(to - from + 1, book.leafType)}
      </button>
    </form>
  );
}
