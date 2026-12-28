/**
 * CLI (development only, not CI): node scripts/verify-texts.ts [collection-key ...]
 *
 * Checks the reading screen's texts against the live Sefaria (docs/design/reading-screen.md,
 * section 7): for the first and the last passage of every book, the chosen version exists with an
 * allowed license, and its number of paragraphs equals the number of segment units (mishnayot,
 * se'ifim, halachot) in the catalog. Uses an in-memory copy of the catalog (migrations + seeds), not
 * a real database. Slow and polite: one request every 2 seconds.
 */
import { TEXT_COLLECTIONS, TEXT_VERSIONS } from '../src/config/textSources.ts';
import { isPassage } from '../src/repositories/textRepository.ts';
import { createSefariaClient } from '../src/services/sefariaClient.ts';
import { createTestDatabase } from '../test/helpers/testDb.ts';

const DELAY_MS = 2000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Passage = { id: number; ref: string; rootKey: string; segmentUnits: number };

async function main() {
  const keys = process.argv.slice(2).length > 0 ? process.argv.slice(2) : TEXT_COLLECTIONS;
  const { pg } = await createTestDatabase();
  const { rows } = await pg.query<Passage>(
    `select u.id::int as id, u.sefaria_ref as ref, r.catalog_key as "rootKey",
       (select count(*)::int from public.content_units c
        join public.unit_types t on t.code = c.unit_type and t.is_segment
        where c.parent_id = u.id) as "segmentUnits"
     from public.content_units u
     join public.content_units r on r.id = u.root_id
     where u.owner_id is null and r.catalog_key = any($1) and ${isPassage('u')}
     order by r.position, u.sort_path`,
    [keys],
  );
  await pg.close();

  // A book is the reference without its place: `Mishnah Berakhot 1` → `Mishnah Berakhot`.
  const books = new Map<string, Passage[]>();
  for (const passage of rows) {
    const book = passage.ref.replace(/ \d[\w:-]*$/, '');
    books.set(book, [...(books.get(book) ?? []), passage]);
  }
  const samples = [...books.values()].flatMap((list) =>
    list.length > 1 ? [list[0]!, list.at(-1)!] : list,
  );
  console.log(`${rows.length} passages in ${books.size} books; checking ${samples.length}.`);

  const client = createSefariaClient({ timeoutMs: 20_000 });
  const problems: string[] = [];
  const used = new Map<string, number>();
  for (const [i, passage] of samples.entries()) {
    try {
      const text = await client.fetchText(passage.ref, TEXT_VERSIONS[passage.rootKey] ?? []);
      if (!text) {
        problems.push(`${passage.ref}: no allowed version`);
      } else {
        const name = `${passage.rootKey}: ${text.versionTitle} (${text.license})`;
        used.set(name, (used.get(name) ?? 0) + 1);
        if (passage.segmentUnits > 0 && passage.segmentUnits !== text.segments.length) {
          problems.push(
            `${passage.ref}: ${passage.segmentUnits} units, ${text.segments.length} paragraphs`,
          );
        }
        if (text.segments.some((s) => s.length === 0)) {
          problems.push(`${passage.ref}: empty paragraphs`);
        }
      }
    } catch (err) {
      problems.push(`${passage.ref}: ${err instanceof Error ? err.message : String(err)}`);
    }
    if ((i + 1) % 25 === 0) console.log(`  ${i + 1}/${samples.length}`);
    await sleep(DELAY_MS);
  }

  console.log('\nVersions used:');
  for (const [name, count] of used) console.log(`  ${name}: ${count}`);
  console.log(`\nProblems (${problems.length}):`);
  for (const problem of problems) console.log(`  ${problem}`);
  process.exitCode = problems.length > 0 ? 1 : 0;
}

await main();
