/** The Sefaria client: the request it makes, the version it chooses, and its errors. */
import { describe, expect, it } from 'vitest';
import { isAllowedLicense } from '../src/config/textSources.ts';
import {
  createSefariaClient,
  sefariaPageUrl,
  TextSourceError,
  toPlainText,
} from '../src/services/sefariaClient.ts';

type Version = { versionTitle: string; license: string; text: unknown; versionSource?: string };

/** A fake fetch answering `body` (or `status`), with a record of the requests. */
function fakeFetch(body: { versions: Version[] } | null, status = 200, delayMs = 0) {
  const requests: { url: string; headers: Record<string, string> }[] = [];
  let running = 0;
  let maxRunning = 0;
  const fetch = (async (url: string, init?: RequestInit) => {
    requests.push({ url, headers: init?.headers as Record<string, string> });
    running++;
    maxRunning = Math.max(maxRunning, running);
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, delayMs);
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(init.signal!.reason);
        });
      });
      return new Response(body === null ? 'error' : JSON.stringify(body), { status });
    } finally {
      running--;
    }
  }) as typeof globalThis.fetch;
  return { fetch, requests, maxRunning: () => maxRunning };
}

const version = (versionTitle: string, license: string, text: unknown): Version => ({
  versionTitle,
  license,
  text,
});

describe('createSefariaClient', () => {
  it('asks for every version in one request, as text only, with no user details', async () => {
    const fake = fakeFetch({ versions: [version('A', 'Public Domain', ['x'])] });
    const client = createSefariaClient({ fetch: fake.fetch, apiKey: 'key-1' });
    await client.fetchText("Shulchan Arukh, Yoreh De'ah 1", ['A', 'B']);
    const [request] = fake.requests;
    expect(request!.url).toBe(
      "https://www.sefaria.org/api/v3/texts/Shulchan%20Arukh%2C%20Yoreh%20De'ah%201" +
        '?version=hebrew%7CA&version=hebrew%7CB&return_format=text_only',
    );
    expect(request!.headers).toEqual({
      'user-agent': 'maakav-limudi/1.0 (+https://maakav-limudi.onrender.com)',
      'x-api-key': 'key-1',
    });
  });

  it('takes the first version in order of preference whose license is allowed', async () => {
    const fake = fakeFetch({
      versions: [
        version('Nikkud', 'CC-BY-NC', ['refused']),
        version('Second', 'CC-BY-SA', ['שורה <b>ראשונה</b>&nbsp;כאן', ['ב', 'ג']]),
      ],
    });
    const client = createSefariaClient({ fetch: fake.fetch });
    const text = await client.fetchText('Berakhot 2a', ['Nikkud', 'Missing', 'Second']);
    expect(text).toEqual({
      versionTitle: 'Second',
      license: 'CC-BY-SA',
      versionSource: null,
      segments: ['שורה ראשונה כאן', 'ב', 'ג'],
    });
  });

  it('returns null when no version has an allowed license, or no text', async () => {
    const fake = fakeFetch({
      versions: [version('A', 'unknown', ['x']), version('B', 'Public Domain', [])],
    });
    const client = createSefariaClient({ fetch: fake.fetch });
    expect(await client.fetchText('X 1', ['A', 'B'])).toBeNull();
  });

  it('throws TextSourceError when Sefaria fails or is too slow', async () => {
    const failing = createSefariaClient({ fetch: fakeFetch(null, 500).fetch });
    await expect(failing.fetchText('X 1', ['A'])).rejects.toBeInstanceOf(TextSourceError);
    const slow = createSefariaClient({
      fetch: fakeFetch({ versions: [] }, 200, 200).fetch,
      timeoutMs: 20,
    });
    await expect(slow.fetchText('X 1', ['A'])).rejects.toBeInstanceOf(TextSourceError);
  });

  it('sends at most two requests at the same time', async () => {
    const fake = fakeFetch({ versions: [version('A', 'PD', ['x'])] }, 200, 10);
    const client = createSefariaClient({ fetch: fake.fetch });
    await Promise.all(['1', '2', '3', '4', '5'].map((n) => client.fetchText(`X ${n}`, ['A'])));
    expect(fake.requests).toHaveLength(5);
    expect(fake.maxRunning()).toBe(2);
  });
});

describe('isAllowedLicense', () => {
  it('allows only licenses that permit a paid app (decision P1)', () => {
    for (const license of ['Public Domain', 'PD', 'CC0', 'CC-BY', 'CC-BY-SA', 'CC-BY-SA 3.0']) {
      expect(isAllowedLicense(license), license).toBe(true);
    }
    for (const license of ['CC-BY-NC', 'CC-BY-NC-SA', 'Copyright', 'unknown', '', null]) {
      expect(isAllowedLicense(license), String(license)).toBe(false);
    }
  });
});

describe('sefariaPageUrl and toPlainText', () => {
  it('builds the address of a reference at sefaria.org', () => {
    expect(sefariaPageUrl('Mishnah Berakhot 1')).toBe('https://www.sefaria.org/Mishnah_Berakhot.1');
    expect(sefariaPageUrl('Berakhot 2a')).toBe('https://www.sefaria.org/Berakhot.2a');
    expect(sefariaPageUrl('Shulchan Arukh, Orach Chayim 1:3')).toBe(
      'https://www.sefaria.org/Shulchan_Arukh,_Orach_Chayim.1.3',
    );
    expect(sefariaPageUrl('Mishneh Torah, Positive Mitzvot 1-83')).toBe(
      'https://www.sefaria.org/Mishneh_Torah,_Positive_Mitzvot.1-83',
    );
  });

  it('removes markup and leaves plain text', () => {
    expect(toPlainText('<i>א</i>&amp;<script>x</script>  ב&quot;')).toBe('א&x ב"');
  });
});
