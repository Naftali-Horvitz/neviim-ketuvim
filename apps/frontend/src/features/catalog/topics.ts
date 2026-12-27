import type { ContentTopic, ContentUnit } from '@learning-tracker/shared';
import { api } from '../../lib/api/client.ts';

/** A topic with its units (הלכות שבת: simanim רמ״ב–שמ״ד), and its range as a label. */
export type TopicRun = { topic: ContentTopic; units: ContentUnit[]; range: string };

/** The topics of a shared book; a user's own book has none. */
export const loadTopics = (book: ContentUnit): Promise<ContentTopic[]> =>
  book.catalogKey === null ? Promise.resolve([]) : api.getTopics(book.id);

/** The units of each topic, in order; topics whose units are not all among `units` are left out. */
export function topicRuns(units: ContentUnit[], topics: ContentTopic[]): TopicRun[] {
  const index = new Map(units.map((u, i) => [u.id, i]));
  return topics.flatMap((topic) => {
    const [from, to] = [index.get(topic.firstUnitId), index.get(topic.lastUnitId)];
    if (from === undefined || to === undefined || from > to) return [];
    const run = units.slice(from, to + 1);
    const label = (u: ContentUnit) => u.labelHe ?? u.titleHe;
    const range = run.length === 1 ? label(run[0]!) : `${label(run[0]!)}–${label(run.at(-1)!)}`;
    return [{ topic, units: run, range }];
  });
}
