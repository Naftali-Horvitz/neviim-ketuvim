import type { CustomBook, CustomUnitType } from '@learning-tracker/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { MenuItem } from '../../components/Menu.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { api } from '../../lib/api/client.ts';
import { useAction } from '../../lib/api/useAction.ts';
import { useToken } from '../../lib/auth/session.ts';
import { countUnits, unitNouns } from '../../lib/learning.ts';
import { SaveError } from '../tracks/TrackForm.tsx';
import { BookTitleField, UnitCountField } from './BookFields.tsx';
import { isUnitCount, previewUnits } from './bookUnits.ts';

type BookMenuProps = {
  book: CustomBook;
  open: boolean;
  onClose: () => void;
  /** The book changed and should be loaded again. */
  onChanged: () => void;
};

/** The menu of a private book: edit its name and length, or delete it. */
export function BookMenu({ book, open, onClose, onChanged }: BookMenuProps) {
  const [step, setStep] = useState<'menu' | 'edit' | 'delete'>('menu');
  const close = () => {
    setStep('menu');
    onClose();
  };
  return (
    <Sheet open={open} onClose={close} label="אפשרויות ספר">
      {step === 'menu' && (
        <>
          <h2 className="sheet__title">{book.titleHe}</h2>
          <div className="menu">
            <MenuItem
              icon="edit"
              title="עריכת הספר"
              text={`שם ומספר ${unitNouns(book.leafType).plural}`}
              onClick={() => setStep('edit')}
            />
            <MenuItem icon="trash" title="מחיקת הספר" danger onClick={() => setStep('delete')} />
          </div>
          <CancelButton onClick={close} />
        </>
      )}
      {step === 'edit' && (
        <EditBook
          book={book}
          onCancel={close}
          onSaved={() => {
            close();
            onChanged();
          }}
        />
      )}
      {step === 'delete' && <DeleteBook book={book} onCancel={close} />}
    </Sheet>
  );
}

type EditBookProps = { book: CustomBook; onCancel: () => void; onSaved: () => void };

function EditBook({ book, onCancel, onSaved }: EditBookProps) {
  const token = useToken();
  const save = useAction();
  const [title, setTitle] = useState(book.titleHe);
  const [unitCount, setUnitCount] = useState(book.leafCount);
  const valid = isUnitCount(unitCount);
  const removed = valid ? book.leafCount - unitCount : 0;

  return (
    <form
      className="sheet-form"
      onSubmit={(e) => {
        e.preventDefault();
        const update = { title: title.trim(), unitCount };
        void save.run(() => api.updateMyBook(token, book.id, update)).then((ok) => ok && onSaved());
      }}
    >
      <h2 className="sheet__title">עריכת הספר</h2>
      <BookTitleField value={title} onChange={setTitle} />
      <UnitCountField
        noun={unitNouns(book.leafType).plural}
        value={unitCount}
        onChange={setUnitCount}
      />
      {valid && (
        <p className="hint" role="status">
          {previewUnits(book.leafType as CustomUnitType, unitCount)}
          {removed > 0 &&
            `. ${countUnits(removed, book.leafType)} מסוף הספר יימחקו, כולל מה שסומן בהם.`}
          {removed < 0 && '. אם הספר כבר במסלול, הלימוד יחולק מחדש על ימי המסלול.'}
        </p>
      )}
      {save.conflict ? (
        <p className="form-error" role="alert">
          חלק ממה שביקשתם להסיר נמצא במסלול שלכם. הסירו אותו קודם מהמסלול (״עריכת ספרים״).
        </p>
      ) : (
        save.failed && <SaveError />
      )}
      <div className="sheet-actions">
        <button
          type="submit"
          className="button button--primary"
          disabled={save.busy || !valid || !title.trim()}
        >
          שמירה
        </button>
        <CancelButton onClick={onCancel} />
      </div>
    </form>
  );
}

function DeleteBook({ book, onCancel }: { book: CustomBook; onCancel: () => void }) {
  const token = useToken();
  const navigate = useNavigate();
  const remove = useAction();

  const submit = async () => {
    const ok = await remove.run(() => api.deleteMyBook(token, book.id));
    if (ok) void navigate('/catalog', { replace: true });
  };

  return (
    <>
      <h2 className="sheet__title">למחוק את ״{book.titleHe}״?</h2>
      <p className="sheet__text">אי אפשר לשחזר ספר שנמחק.</p>
      {remove.conflict ? (
        <p className="form-error" role="alert">
          הספר נמצא במסלול שלכם. הסירו אותו מהמסלול או מחקו את המסלול, ואז אפשר למחוק את הספר.
        </p>
      ) : (
        remove.failed && <SaveError />
      )}
      <div className="sheet-actions">
        <button
          type="button"
          className="button button--danger"
          disabled={remove.busy}
          onClick={() => void submit()}
        >
          מחיקה
        </button>
        <CancelButton onClick={onCancel} />
      </div>
    </>
  );
}

function CancelButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="button button--quiet" onClick={onClick}>
      ביטול
    </button>
  );
}
