import { BookTile, RowLink } from '../../components/Rows.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { templatesData } from '../../lib/api/tabData.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { countUnits } from '../../lib/learning.ts';

/** The ready-made plans; each leads to the screen that creates a track from it. */
export function TemplateList() {
  const templatesQuery = templatesData();
  const templates = useApiData(templatesQuery.key, templatesQuery.load);
  if (templates.status === 'error')
    return <ErrorState error={templates.error} onRetry={templates.reload} />;
  if (!templates.data) return <LoadingState rows={1} />;
  return (
    <div className="card list">
      {templates.data
        .filter((t) => t.scheduleKind === 'annual')
        .map((t, i) => (
          <RowLink
            key={t.id}
            to={`/tracks/new/template/${encodeURIComponent(t.catalogKey)}`}
            lead={<BookTile index={i + 1} />}
            title={t.titleHe}
            subtitle={`${countUnits(t.leafCount, t.leafType)} · א׳ בתשרי עד כ״ט באלול`}
          />
        ))}
    </div>
  );
}
