import type { CustomUnitType } from '@learning-tracker/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Chips } from '../../components/Controls.tsx';
import { BackHeader } from '../../components/Headers.tsx';
import { api } from '../../lib/api/client.ts';
import { useAction } from '../../lib/api/useAction.ts';
import { useToken } from '../../lib/auth/session.ts';
import { unitNouns } from '../../lib/learning.ts';
import { SaveError } from '../tracks/TrackForm.tsx';
import { BookTitleField, UnitCountField } from './BookFields.tsx';
import { BOOK_UNITS_MAX, isUnitCount, previewUnits } from './bookUnits.ts';

const UNIT_TYPES: CustomUnitType[] = ['chapter', 'daf', 'siman', 'page', 'lesson'];

/** Adding a private book: its name, what it is divided into, and how many of them. */
export function NewBookPage() {
  const token = useToken();
  const navigate = useNavigate();
  const create = useAction();
  const [title, setTitle] = useState('');
  const [unitType, setUnitType] = useState<CustomUnitType>('chapter');
  const [unitCount, setUnitCount] = useState(20);
  const valid = isUnitCount(unitCount);

  const submit = async () => {
    let id = 0;
    const ok = await create.run(async () => {
      ({ id } = await api.createMyBook(token, { title: title.trim(), unitType, unitCount }));
    });
    if (ok) void navigate(`/catalog/my-books/${id}`, { replace: true });
  };

  return (
    <form
      className="page page--narrow"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <BackHeader title="ספר חדש" subtitle="רק אתם רואים אותו" backTo="/catalog" />
      <BookTitleField value={title} onChange={setTitle} />
      <div className="field">
        <span>לפי מה הספר מחולק?</span>
        <Chips
          label="לפי מה הספר מחולק?"
          value={unitType}
          onChange={setUnitType}
          options={UNIT_TYPES.map((value) => ({ value, label: unitNouns(value).plural }))}
        />
      </div>
      <UnitCountField noun={unitNouns(unitType).plural} value={unitCount} onChange={setUnitCount} />
      <p className="hint" role="status">
        {valid
          ? previewUnits(unitType, unitCount)
          : `בחרו מספר בין 1 ל־${BOOK_UNITS_MAX.toLocaleString('he-IL')}.`}
      </p>
      {create.conflict ? (
        <p className="form-error" role="alert">
          הגעתם למספר הספרים המרבי. מחקו ספר ישן כדי להוסיף חדש.
        </p>
      ) : (
        create.failed && <SaveError />
      )}
      <button
        type="submit"
        className="button button--primary"
        disabled={create.busy || !valid || !title.trim()}
      >
        {create.busy ? 'מוסיפים…' : 'הוספת הספר'}
      </button>
    </form>
  );
}
