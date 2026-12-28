import type { ContentUnit, UnitProgress } from '@learning-tracker/shared';
import { Link, useLocation } from 'react-router';
import { Icon } from '../../components/Icon.tsx';
import { BookTile } from '../../components/Rows.tsx';
import { api } from '../../lib/api/client.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useSession } from '../../lib/auth/session.ts';
import { commonType, countUnits, gridClass, unitNouns } from '../../lib/learning.ts';
import { readingTarget, type ReaderState } from '../reading/paths.ts';
import './catalog.css';
import type { TopicRun } from './topics.ts';

type BookUnitsProps = {
  book: ContentUnit;
  units: ContentUnit[];
  topics?: TopicRun[];
  /** Reading mode: every cell opens the next level, and the last level the reading screen. */
  reading?: boolean;
};

/**
 * A book with its units; those learned in one of the user's tracks are marked. A book with topics
 * (a part of the Shulchan Aruch) shows a list of topics, each opening the grid of its units.
 */
export function BookUnits({ book, units, topics = [], reading = false }: BookUnitsProps) {
  const { token } = useSession();
  const progress = useApiData(token ? `unit-progress:${book.id}` : null, () =>
    api.getUnitProgress(token!, book.id),
  );
  const tracks: UnitProgress[] = progress.data ?? [];
  const learned = new Set(tracks.flatMap((t) => t.completedUnitIds));
  return (
    <>
      {!reading && (
        <section className="card row">
          <BookTile />
          <span className="row__text">
            <span className="row__title">{book.titleHe}</span>
            <span className="row__subtitle">{countUnits(book.leafCount, book.leafType)}</span>
          </span>
        </section>
      )}
      {tracks.map((t) => (
        <Link key={t.trackId} to={`/tracks/${t.trackId}`} className="in-track">
          <Icon name="check" size={20} />
          <span>
            במסלול שלך ״{t.title}״ · {t.completedCount} מתוך {t.leafCount} נלמדו
          </span>
        </Link>
      ))}
      {topics.length > 0 ? (
        <>
          <h2 className="section-title">נושאים</h2>
          <ul className="card list page__scroll">
            {topics.map(({ topic, units: run, range }) => (
              <li key={topic.id}>
                <details className="topic">
                  <summary className="row">
                    <span className="row__text">
                      <span className="row__title">{topic.titleHe}</span>
                      <span className="row__subtitle">
                        {range} · {countUnits(run.length, commonType(run.map((u) => u.unitType)))}
                      </span>
                    </span>
                    <span className="topic__arrow">
                      <Icon name="chevronDown" size={20} />
                    </span>
                  </summary>
                  <UnitGrid units={run} learned={learned} reading={reading} />
                </details>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <h2 className="section-title">
            {unitNouns(commonType(units.map((u) => u.unitType)) ?? book.leafType).plural}
          </h2>
          <div className="page__scroll">
            <UnitGrid units={units} learned={learned} reading={reading} />
          </div>
        </>
      )}
    </>
  );
}

type UnitGridProps = { units: ContentUnit[]; learned: ReadonlySet<number>; reading: boolean };

function UnitGrid({ units, learned, reading }: UnitGridProps) {
  const { pathname } = useLocation();
  return (
    <ul className={gridClass(units)}>
      {units.map((c) => {
        const className = learned.has(c.id)
          ? 'chapters__cell chapters__cell--done'
          : 'chapters__cell';
        const content = (
          <>
            {c.labelHe ?? c.titleHe}
            {learned.has(c.id) && <span className="visually-hidden"> נלמד</span>}
          </>
        );
        return reading && c.readable ? (
          <li key={c.id}>
            <Link
              to={readingTarget(c)}
              state={{ back: pathname } satisfies ReaderState}
              className={className}
              aria-label={c.titleHe + (learned.has(c.id) ? ', נלמד' : '')}
            >
              {content}
            </Link>
          </li>
        ) : (
          <li key={c.id} className={className}>
            {content}
          </li>
        );
      })}
    </ul>
  );
}
