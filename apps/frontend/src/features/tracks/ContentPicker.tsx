import type { ContentUnit } from '@learning-tracker/shared';
import { useState } from 'react';
import { Chips, SearchField } from '../../components/Controls.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api } from '../../lib/api/client.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { countUnits } from '../../lib/learning.ts';
import type { ShelfGroup } from '../catalog/shelf.ts';
import { rangeOf, wholeBook, type BookChoice, type Selection } from './selection.ts';

type ContentPickerProps = {
  library: ShelfGroup[];
  selection: Selection;
  onChange: (selection: Selection) => void;
};

/** Choosing the books of a track, each whole or as a range of chapters. */
export function ContentPicker({ library, selection, onChange }: ContentPickerProps) {
  const [text, setText] = useState('');
  const [groupId, setGroupId] = useState<number | null>(null);
  const [rangeBook, setRangeBook] = useState<ContentUnit | null>(null);
  const query = text.trim();
  const books = library
    .filter((g) => groupId === null || g.unit.id === groupId)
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
          ...library.map((g) => ({ value: g.unit.id, label: g.unit.titleHe })),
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
                      ? `פרקים ${choice.label} · ${countUnits(choice.count)}`
                      : countUnits(book.leafCount)}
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
  const chapters = useApiData(`children:${book.id}`, () => api.getChildren(book.id));
  const [range, setRange] = useState<{ from: number; to: number } | null>(null);
  if (chapters.status === 'error')
    return <ErrorState error={chapters.error} onRetry={chapters.reload} />;
  if (!chapters.data) return <LoadingState rows={1} />;

  const all = chapters.data;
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
          מפרק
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
          עד פרק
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
        בחירת {countUnits(to - from + 1)}
      </button>
    </form>
  );
}
