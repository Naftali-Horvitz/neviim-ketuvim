import type { Track } from '@learning-tracker/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Icon, type IconName } from '../../components/Icon.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { api } from '../../lib/api/client.ts';
import { useAction } from '../../lib/api/useAction.ts';
import { useToken } from '../../lib/auth/session.ts';
import { SaveError, TitleField } from './TrackForm.tsx';

type TrackMenuProps = {
  track: Track;
  open: boolean;
  onClose: () => void;
  /** The track changed and should be loaded again. */
  onChanged: () => void;
};

/** The track's menu: rename, edit content, start over, delete. */
export function TrackMenu({ track, open, onClose, onChanged }: TrackMenuProps) {
  const token = useToken();
  const navigate = useNavigate();
  const action = useAction();
  const [step, setStep] = useState<'menu' | 'rename' | 'restart' | 'delete'>('menu');
  const [title, setTitle] = useState(track.title);

  const close = () => {
    setStep('menu');
    onClose();
  };
  const run = async (change: () => Promise<unknown>, then: () => void) => {
    if (!(await action.run(change))) return;
    close();
    then();
  };
  const cancel = (
    <button type="button" className="button button--quiet" onClick={close}>
      ביטול
    </button>
  );

  return (
    <Sheet open={open} onClose={close} label="אפשרויות מסלול">
      {step === 'menu' && (
        <>
          <h2 className="sheet__title">{track.title}</h2>
          <div className="menu">
            <MenuItem
              icon="edit"
              title="שינוי שם"
              onClick={() => {
                setTitle(track.title);
                setStep('rename');
              }}
            />
            <MenuItem
              icon="book"
              title="עריכת ספרים"
              text="הוספה או הסרה של ספרים"
              onClick={() => void navigate(`/tracks/${track.id}/edit`)}
            />
            <MenuItem
              icon="refresh"
              title="התחלה מחדש"
              text="סבב חדש מההתחלה"
              onClick={() => setStep('restart')}
            />
            <MenuItem icon="trash" title="מחיקת מסלול" danger onClick={() => setStep('delete')} />
          </div>
          {cancel}
        </>
      )}
      {step === 'rename' && (
        <form
          className="sheet-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => api.renameTrack(token, track.id, title.trim()), onChanged);
          }}
        >
          <h2 className="sheet__title">שינוי שם</h2>
          <TitleField value={title} onChange={setTitle} />
          {action.failed && <SaveError />}
          <div className="sheet-actions">
            <button
              type="submit"
              className="button button--primary"
              disabled={action.busy || !title.trim()}
            >
              שמירה
            </button>
            {cancel}
          </div>
        </form>
      )}
      {step === 'restart' && (
        <>
          <h2 className="sheet__title">להתחיל מחדש את ״{track.title}״?</h2>
          <p className="sheet__text">
            {track.schedule.kind === 'custom'
              ? 'כל הסימונים במסלול יימחקו, והלוח יתחיל מהיום באותו מספר ימים. אי אפשר לשחזר את הסימונים.'
              : 'כל הסימונים במסלול יימחקו, ואי אפשר לשחזר אותם. תאריכי הלוח לא ישתנו.'}
          </p>
          {action.failed && <SaveError />}
          <div className="sheet-actions">
            <button
              type="button"
              className="button button--danger"
              disabled={action.busy}
              onClick={() => void run(() => api.restartTrack(token, track.id), onChanged)}
            >
              התחלה מחדש
            </button>
            {cancel}
          </div>
        </>
      )}
      {step === 'delete' && (
        <>
          <h2 className="sheet__title">למחוק את ״{track.title}״?</h2>
          <p className="sheet__text">כל ההתקדמות במסלול תימחק, ואי אפשר לשחזר אותה.</p>
          {action.failed && <SaveError />}
          <div className="sheet-actions">
            <button
              type="button"
              className="button button--danger"
              disabled={action.busy}
              onClick={() =>
                void run(
                  () => api.deleteTrack(token, track.id),
                  () => void navigate('/', { replace: true }),
                )
              }
            >
              מחיקה
            </button>
            {cancel}
          </div>
        </>
      )}
    </Sheet>
  );
}

type MenuItemProps = {
  icon: IconName;
  title: string;
  text?: string;
  danger?: boolean;
  onClick: () => void;
};

function MenuItem({ icon, title, text, danger, onClick }: MenuItemProps) {
  return (
    <button
      type="button"
      className={danger ? 'menu__item menu__item--danger' : 'menu__item'}
      onClick={onClick}
    >
      <span className="menu__icon">
        <Icon name={icon} size={20} />
      </span>
      <span className="row__text">
        <span className="row__title">{title}</span>
        {text && <span className="row__subtitle">{text}</span>}
      </span>
    </button>
  );
}
