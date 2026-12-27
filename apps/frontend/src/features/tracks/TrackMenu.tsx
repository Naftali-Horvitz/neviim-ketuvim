import type { Track } from '@learning-tracker/shared';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { MenuItem } from '../../components/Menu.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { api } from '../../lib/api/client.ts';
import { useAction } from '../../lib/api/useAction.ts';
import { useToken } from '../../lib/auth/session.ts';
import { SaveError, TitleField } from './TrackForm.tsx';

/** What the track's sheet shows: the list of actions, or one of them. */
export type TrackMenuStep = 'menu' | 'rename' | 'restart' | 'delete';

/** The track's actions, as menu rows: in the sheet, and at the bottom of the track screen. */
function TrackActionItems({
  track,
  onStep,
}: {
  track: Track;
  onStep: (step: TrackMenuStep) => void;
}) {
  const navigate = useNavigate();
  return (
    <>
      <MenuItem icon="edit" title="שינוי שם" onClick={() => onStep('rename')} />
      {/* A daily cycle keeps the content of its cycle. */}
      {track.schedule.kind !== 'fixed_cycle' && (
        <MenuItem
          icon="book"
          title="עריכת ספרים"
          text="הוספה או הסרה של ספרים"
          onClick={() => void navigate(`/tracks/${track.id}/edit`)}
        />
      )}
      <MenuItem
        icon="refresh"
        title="התחלה מחדש"
        text="סבב חדש מההתחלה"
        onClick={() => onStep('restart')}
      />
      <MenuItem icon="trash" title="מחיקת מסלול" danger onClick={() => onStep('delete')} />
    </>
  );
}

/** The track's actions at the bottom of the track screen, open without looking for a menu. */
export function TrackActions(props: { track: Track; onStep: (step: TrackMenuStep) => void }) {
  return (
    <section className="track-actions" aria-labelledby="track-actions-title">
      <h2 className="section-title" id="track-actions-title">
        ניהול המסלול
      </h2>
      <div className="card menu track-actions__list">
        <TrackActionItems {...props} />
      </div>
    </section>
  );
}

type TrackMenuProps = {
  track: Track;
  /** What the sheet shows; null when it is closed. */
  step: TrackMenuStep | null;
  onStep: (step: TrackMenuStep | null) => void;
  /** The track changed and should be loaded again. */
  onChanged: () => void;
};

/** The track's sheet: rename, edit content, start over, delete. */
export function TrackMenu({ track, step, onStep, onChanged }: TrackMenuProps) {
  const token = useToken();
  const navigate = useNavigate();
  const action = useAction();

  const close = () => onStep(null);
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
    <Sheet open={step !== null} onClose={close} label="אפשרויות מסלול">
      {step === 'menu' && (
        <>
          <h2 className="sheet__title">{track.title}</h2>
          <div className="menu">
            <TrackActionItems track={track} onStep={onStep} />
          </div>
          {cancel}
        </>
      )}
      {step === 'rename' && (
        <RenameForm
          title={track.title}
          busy={action.busy}
          failed={action.failed}
          cancel={cancel}
          onSave={(title) => void run(() => api.renameTrack(token, track.id, title), onChanged)}
        />
      )}
      {step === 'restart' && (
        <>
          <h2 className="sheet__title">להתחיל מחדש את ״{track.title}״?</h2>
          <p className="sheet__text">
            {track.schedule.kind === 'custom'
              ? 'כל הסימונים במסלול יימחקו, והלוח יתחיל מהיום באותו מספר ימי לימוד. אי אפשר לשחזר את הסימונים.'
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

type RenameFormProps = {
  title: string;
  busy: boolean;
  failed: boolean;
  cancel: ReactNode;
  onSave: (title: string) => void;
};

/** Starts from the track's current name each time it is opened. */
function RenameForm({ title: current, busy, failed, cancel, onSave }: RenameFormProps) {
  const [title, setTitle] = useState(current);
  return (
    <form
      className="sheet-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(title.trim());
      }}
    >
      <h2 className="sheet__title">שינוי שם</h2>
      <TitleField value={title} onChange={setTitle} />
      {failed && <SaveError />}
      <div className="sheet-actions">
        <button type="submit" className="button button--primary" disabled={busy || !title.trim()}>
          שמירה
        </button>
        {cancel}
      </div>
    </form>
  );
}
