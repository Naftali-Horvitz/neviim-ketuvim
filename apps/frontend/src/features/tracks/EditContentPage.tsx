import type { Track } from '@learning-tracker/shared';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { BackHeader } from '../../components/Headers.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api, ApiError } from '../../lib/api/client.ts';
import { useAction } from '../../lib/api/useAction.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useToken } from '../../lib/auth/session.ts';
import { loadLibrary, type ShelfGroup } from '../catalog/shelf.ts';
import { NotFoundPage } from '../common/NotFoundPage.tsx';
import { ContentPicker } from './ContentPicker.tsx';
import { countSelected, toSelection, toUnitIds } from './selection.ts';
import { SaveError, SelectionSummary } from './TrackForm.tsx';
import './tracks.css';

/** Adding and removing books of an existing track. */
export function EditContentPage() {
  const token = useToken();
  const id = useParams().trackId!;
  const data = useApiData(`edit:${id}`, () =>
    Promise.all([api.getTrack(token, id), loadLibrary()]),
  );
  if (data.error instanceof ApiError && [400, 404].includes(data.error.status ?? 0)) {
    return <NotFoundPage />;
  }
  if (data.status === 'error') return <ErrorState error={data.error} onRetry={data.reload} />;
  if (!data.data) return <LoadingState rows={5} />;
  const [track, library] = data.data;
  return <EditForm track={track} library={library} />;
}

function EditForm({ track, library }: { track: Track; library: ShelfGroup[] }) {
  const token = useToken();
  const navigate = useNavigate();
  const save = useAction();
  const [selection, setSelection] = useState(() => toSelection(library, track.units));
  const count = countSelected(selection);

  const submit = async () => {
    const ok = await save.run(() =>
      api.setTrackContent(token, track.id, toUnitIds(library, selection)),
    );
    if (ok) void navigate(`/tracks/${track.id}`, { replace: true });
  };

  return (
    <div className="page page--narrow">
      <BackHeader title="עריכת ספרים" subtitle={track.title} backTo={`/tracks/${track.id}`} />
      <p className="hint">
        הלימוד יחולק מחדש על ימי המסלול. מה שכבר סומן יישמר, חוץ מפרקים שתסירו.
      </p>
      <ContentPicker library={library} selection={selection} onChange={setSelection} />
      {save.failed && <SaveError />}
      <div className="action-bar">
        <SelectionSummary books={selection.size} units={count} />
        <button
          type="button"
          className="button button--primary"
          disabled={save.busy || count === 0}
          onClick={() => void submit()}
        >
          {save.busy ? 'שומרים…' : 'שמירה'}
        </button>
      </div>
    </div>
  );
}
