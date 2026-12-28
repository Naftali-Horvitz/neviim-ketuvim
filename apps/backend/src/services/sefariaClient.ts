/**
 * The only code that talks to Sefaria (docs/design/reading-screen.md, section 5): the text of one
 * passage, in the first allowed version. Nothing about the user is sent, only the reference.
 */
import { isAllowedLicense } from '../config/textSources.ts';

export const SEFARIA_URL = 'https://www.sefaria.org';
const USER_AGENT = 'maakav-limudi/1.0 (+https://maakav-limudi.onrender.com)';

/** The text of one passage. */
export type SefariaText = {
  versionTitle: string;
  license: string;
  versionSource: string | null;
  /** One string per segment, in order, as plain text (may be empty). */
  segments: string[];
};

/** Sefaria failed, was too slow, or answered something that is not a text. */
export class TextSourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TextSourceError';
  }
}

export type SefariaClient = {
  /**
   * The text of `ref` in the first of `versions` that Sefaria has with an allowed license, or null
   * when it has none of them. Throws TextSourceError when Sefaria fails.
   */
  fetchText(ref: string, versions: readonly string[]): Promise<SefariaText | null>;
};

type Options = {
  fetch?: typeof globalThis.fetch;
  baseUrl?: string;
  timeoutMs?: number;
  /** Requests to Sefaria at the same time, at most. */
  maxConcurrent?: number;
  /** Optional free Sefaria API key (backend only). */
  apiKey?: string;
};

/**
 * The address of a reference at sefaria.org: the book's name with underscores, then the place with
 * dots (`Shulchan Arukh, Orach Chayim 1:3` → `.../Shulchan_Arukh,_Orach_Chayim.1.3`).
 */
export function sefariaPageUrl(ref: string): string {
  const match = /^(.*) (\d[\w:-]*)$/.exec(ref);
  const name = encodeURIComponent((match ? match[1]! : ref).replace(/ /g, '_')).replace(
    /%2C/g,
    ',',
  );
  const place = match ? `.${encodeURIComponent(match[2]!.replace(/:/g, '.'))}` : '';
  return `${SEFARIA_URL}/${name}${place}`;
}

const ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  '#39': "'",
};

/** Plain text: `text_only` already removes Sefaria's markup; any tag left is removed too. */
export function toPlainText(value: string): string {
  return value
    .replace(/<[^>]*>/g, '')
    .replace(/&(nbsp|amp|quot|apos|lt|gt|#39);/g, (_, name: string) => ENTITIES[name]!)
    .replace(/\s+/g, ' ')
    .trim();
}

/** A section's text is a string or nested arrays of strings (a range of chapters): flattened. */
function flatten(text: unknown, out: string[] = []): string[] {
  if (typeof text === 'string') out.push(toPlainText(text));
  else if (Array.isArray(text)) for (const item of text) flatten(item, out);
  return out;
}

type Version = {
  versionTitle?: unknown;
  license?: unknown;
  versionSource?: unknown;
  text?: unknown;
};

/** At most `limit` tasks at the same time; the rest wait in order. */
function createLimiter(limit: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (running >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
    running++;
    try {
      return await task();
    } finally {
      running--;
      waiting.shift()?.();
    }
  };
}

export function createSefariaClient({
  fetch = globalThis.fetch,
  baseUrl = SEFARIA_URL,
  timeoutMs = 8000,
  maxConcurrent = 2,
  apiKey,
}: Options = {}): SefariaClient {
  const limit = createLimiter(maxConcurrent);
  return {
    fetchText: (ref, versions) =>
      limit(async () => {
        const query = versions
          .map((v) => `version=${encodeURIComponent(`hebrew|${v}`)}`)
          .concat('return_format=text_only')
          .join('&');
        const headers: Record<string, string> = { 'user-agent': USER_AGENT };
        if (apiKey) headers['x-api-key'] = apiKey;
        let body: { versions?: Version[] };
        try {
          const res = await fetch(`${baseUrl}/api/v3/texts/${encodeURIComponent(ref)}?${query}`, {
            headers,
            signal: AbortSignal.timeout(timeoutMs),
          });
          if (!res.ok) throw new TextSourceError(`Sefaria answered ${res.status} for ${ref}`);
          body = (await res.json()) as typeof body;
        } catch (err) {
          if (err instanceof TextSourceError) throw err;
          throw new TextSourceError(
            `Sefaria failed for ${ref}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
        const found = Array.isArray(body.versions) ? body.versions : [];
        for (const title of versions) {
          const version = found.find((v) => v.versionTitle === title);
          if (!version || !isAllowedLicense(version.license)) continue;
          const segments = flatten(version.text);
          if (segments.length === 0) continue;
          return {
            versionTitle: title,
            license: String(version.license),
            versionSource: typeof version.versionSource === 'string' ? version.versionSource : null,
            segments,
          };
        }
        return null;
      }),
  };
}
