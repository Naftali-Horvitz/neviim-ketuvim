import type { TextPassage, UnitText } from '@learning-tracker/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { BackHeader } from '../../components/Headers.tsx';
import { Icon } from '../../components/Icon.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api, ApiError } from '../../lib/api/client.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useSession, useToken } from '../../lib/auth/session.ts';
import { NotFoundPage } from '../common/NotFoundPage.tsx';
import { ReaderMenu } from './ReaderMenu.tsx';
import type { ReaderState } from './paths.ts';
import { PassageText } from './ReadingText.tsx';
import './reading.css';

/** Passages kept on the screen at once; those far away are removed (and kept in memory). */
const MAX_PASSAGES = 6;
/** Texts do not change: once loaded they are not loaded again while the app is open. */
const TEXT_STALE = Infinity;

/** Loads the text of a unit (null: nothing to load). */
function useUnitText(id: number | null) {
  const token = useToken();
  return useApiData(id === null ? null : `text:${id}`, () => api.getUnitText(token, id!), {
    staleTime: TEXT_STALE,
  });
}

/**
 * The reading screen from the catalog (docs/design/reading-screen.md, section 3.1): it opens at the
 * chosen unit, and the user scrolls back and on through the collection. The passages around the
 * ones on the screen are fetched ahead, so there is no waiting at the edges.
 */
export function ReaderPage() {
  const id = Number(useParams().unitId);
  const valid = Number.isInteger(id) && id > 0;
  const text = useUnitText(valid ? id : null);
  const back = (useLocation().state as ReaderState)?.back ?? '/catalog';

  if (
    !valid ||
    (text.error instanceof ApiError && text.error.status === 404 && !isTextError(text.error))
  ) {
    return <NotFoundPage />;
  }
  if (text.status === 'error') {
    return (
      <div className="page page--fill reader">
        <BackHeader title="לימוד" backTo={back} />
        <TextError error={text.error} onRetry={text.reload} />
      </div>
    );
  }
  if (!text.data) {
    return (
      <div className="page page--fill reader">
        <BackHeader title="לימוד" backTo={back} />
        <LoadingState rows={6} />
      </div>
    );
  }
  return <Reader key={id} first={text.data} back={back} />;
}

const isTextError = (error: unknown) => error instanceof ApiError && error.code.startsWith('TEXT_');

/** The error of a text, in words: it has no allowed text, or the source failed. */
export function TextError({ error, onRetry }: { error: Error | undefined; onRetry: () => void }) {
  if (error instanceof ApiError && error.code === 'TEXT_UNAVAILABLE') {
    return (
      <p className="hint reader__note" role="status">
        הטקסט הזה לא זמין באפליקציה.
      </p>
    );
  }
  if (error instanceof ApiError && error.code === 'TEXT_SOURCE_FAILED') {
    return (
      <div className="reader__note" role="alert">
        <p className="hint">הטקסט לא זמין כרגע. אפשר לנסות שוב בעוד רגע.</p>
        <button type="button" className="button button--outline button--small" onClick={onRetry}>
          נסו שוב
        </button>
      </div>
    );
  }
  return <ErrorState error={error} onRetry={onRetry} />;
}

type ReaderProps = { first: UnitText; back: string };

function Reader({ first, back }: ReaderProps) {
  const queryClient = useQueryClient();
  const { auth } = useSession();
  const user = auth.status === 'signed-in' ? auth.session.user.id : null;
  const token = useToken();
  // The passages of the first answer are put in memory under their own ids before anything is
  // drawn, so they are not loaded again.
  const [ids, setIds] = useState(() => {
    for (const passage of first.passages) {
      queryClient.setQueryData([user, `text:${passage.unitId}`], {
        passages: [passage],
        focusUnitId: null,
      } satisfies UnitText);
    }
    return first.passages.map((p) => p.unitId);
  });
  /** The passages loaded so far, by id (their neighbours decide what comes before and after). */
  const [loaded, setLoaded] = useState(() => new Map(first.passages.map((p) => [p.unitId, p])));
  const [current, setCurrent] = useState(first.passages[0]!.unitId);
  const [menuOpen, setMenuOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  /** The passage at the top of the screen and how far into it the user is, kept in place. */
  const anchor = useRef<{ id: number; offset: number } | null>(null);
  const positioned = useRef(false);

  const prefetch = useCallback(
    (id: number | null) => {
      if (id === null) return;
      void queryClient.prefetchQuery({
        queryKey: [user, `text:${id}`],
        queryFn: () => api.getUnitText(token, id),
        staleTime: TEXT_STALE,
      });
    },
    [queryClient, token, user],
  );

  const onLoaded = useCallback(
    (passage: TextPassage) => {
      setLoaded((map) =>
        map.get(passage.unitId) === passage ? map : new Map(map).set(passage.unitId, passage),
      );
      prefetch(passage.prevUnitId);
      prefetch(passage.nextUnitId);
    },
    [prefetch],
  );

  const blockOf = (id: number) =>
    scroller.current?.querySelector<HTMLElement>(`[data-passage="${id}"]`) ?? null;

  /** Remembers which passage is at the top of the screen, and names it in the header. */
  const measure = useCallback(() => {
    const box = scroller.current;
    if (!box) return;
    const blocks = [...box.querySelectorAll<HTMLElement>('[data-passage]')];
    const top = box.scrollTop;
    const block = blocks.find((b) => b.offsetTop + b.offsetHeight > top + 8) ?? blocks.at(-1);
    if (!block) return;
    const id = Number(block.dataset.passage);
    anchor.current = { id, offset: block.offsetTop - top };
    setCurrent(id);
  }, []);

  /** Puts the remembered passage back where it was, after something above it changed size. */
  const restore = useCallback(() => {
    const box = scroller.current;
    const a = anchor.current;
    if (!box || !a) return;
    const block = blockOf(a.id);
    if (block) box.scrollTop = block.offsetTop - a.offset;
  }, []);

  /**
   * Brings the chosen unit (a mishnah), or the first passage, to the top. On a wide screen a short
   * chapter cannot scroll that far until the next one is added below it: it is tried again as the
   * text grows, until it is there or the user scrolls.
   */
  const placing = useRef(true);
  const place = useCallback(() => {
    const box = scroller.current;
    const target =
      (first.focusUnitId !== null &&
        box?.querySelector<HTMLElement>(`[data-unit="${first.focusUnitId}"]`)) ||
      blockOf(first.passages[0]!.unitId);
    if (!box || !target) return;
    const goal = target.offsetTop - 8;
    box.scrollTop = goal;
    if (Math.abs(box.scrollTop - goal) <= 2) placing.current = false;
    positioned.current = true;
    measure();
  }, [first, measure]);
  const settle = useCallback(() => (placing.current ? place() : restore()), [place, restore]);

  useLayoutEffect(settle, [ids, settle]);

  // Texts that finish loading above change the height: the passage being read stays in place.
  useEffect(() => {
    const box = scroller.current;
    const content = box?.firstElementChild;
    if (!box || !content) return;
    const observer = new ResizeObserver(settle);
    observer.observe(content);
    // Once the user scrolls, the screen stops placing the chosen unit.
    const stop = () => (placing.current = false);
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
    for (const name of events) box.addEventListener(name, stop, { passive: true });
    return () => {
      observer.disconnect();
      for (const name of events) box.removeEventListener(name, stop);
    };
  }, [settle]);

  // Near an edge (about one screen before it), the next passage is added on that side.
  const firstPassage = loaded.get(ids[0]!);
  const lastPassage = loaded.get(ids.at(-1)!);
  const before = firstPassage?.prevUnitId ?? null;
  const after = lastPassage?.nextUnitId ?? null;
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const edge = (entry.target as HTMLElement).dataset.edge;
          if (edge === 'end' && after !== null) {
            setIds((list) => (list.includes(after) ? list : [...list, after].slice(-MAX_PASSAGES)));
          }
          if (edge === 'start' && before !== null && positioned.current) {
            setIds((list) =>
              list.includes(before) ? list : [before, ...list].slice(0, MAX_PASSAGES),
            );
          }
        }
      },
      { root: box, rootMargin: '100% 0px' },
    );
    for (const edge of box.querySelectorAll('[data-edge]')) observer.observe(edge);
    return () => observer.disconnect();
  }, [before, after]);

  const frame = useRef(0);
  const onScroll = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(measure);
  };

  const shown = loaded.get(current) ?? first.passages[0]!;
  return (
    <div className="page page--fill reader">
      <BackHeader
        title={shown.titleHe}
        backTo={back}
        actions={
          <button
            type="button"
            className="icon-button"
            aria-label="אפשרויות קריאה"
            onClick={() => setMenuOpen(true)}
          >
            <Icon name="more" />
          </button>
        }
      />
      <div className="page__scroll reader__scroll" ref={scroller} onScroll={onScroll}>
        <div className="reader__content">
          <div data-edge="start" className="reader__edge">
            {before === null && firstPassage && <span className="hint">תחילת הספר</span>}
          </div>
          {ids.map((id) => (
            <PassageBlock key={id} id={id} focusUnitId={first.focusUnitId} onLoaded={onLoaded} />
          ))}
          <div data-edge="end" className="reader__edge">
            {after === null && lastPassage && <span className="hint">סוף הספר</span>}
          </div>
        </div>
      </div>
      <ReaderMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        passages={[...loaded.values()]}
        sefariaUrl={shown.sefariaUrl}
      />
    </div>
  );
}

type PassageBlockProps = {
  id: number;
  focusUnitId: number | null;
  onLoaded: (passage: TextPassage) => void;
};

/** One passage of the reader: its text once loaded, a placeholder before. */
function PassageBlock({ id, focusUnitId, onLoaded }: PassageBlockProps) {
  const text = useUnitText(id);
  const passage = text.data?.passages.find((p) => p.unitId === id) ?? text.data?.passages[0];
  useEffect(() => {
    if (passage) onLoaded(passage);
  }, [passage, onLoaded]);
  return (
    <section className="reader__passage" data-passage={id} aria-busy={!passage}>
      {passage ? (
        <PassageText passage={passage} focusUnitId={focusUnitId} />
      ) : text.status === 'error' ? (
        <TextError error={text.error} onRetry={text.reload} />
      ) : (
        <LoadingState rows={4} />
      )}
    </section>
  );
}
