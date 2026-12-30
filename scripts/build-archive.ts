/**
 * Lays the episode archive out for the API: `.archive/index.json` plus one
 * gzipped JSON file per episode under `.archive/episodes/`.
 *
 * Runs before `next build` (see the `build` script). The whole archive is
 * 96 MB of JSON; parsing it costs a second and a third of a gigabyte of
 * memory on every cold function instance. Split like this, a request reads
 * the 3 MB index or a 10 KB episode and nothing else.
 *
 * Skipped when the index is less than a day old; `--force` rebuilds anyway.
 * `ARCHIVE_SOURCE=/path/to/jeopardy.json.gz` reads a local copy instead of
 * downloading, for offline work and tests.
 */
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { buildArchiveIndex } from "../src/lib/data/archive-index";
import type { RawEpisodeMap } from "../src/lib/data/archive-source";
import {
  archiveDirName,
  archiveEpisodesDir,
  archiveIndexFile,
  episodeFileName,
} from "../src/lib/data/archive-store";

// Same data the upstream howardchung/jeopardy app uses, straight from the
// release branch of its parser.
const ARCHIVE_URL =
  "https://raw.githubusercontent.com/howardchung/j-archive-parser/release/jeopardy.json.gz";
const FRESH_MS = 24 * 60 * 60 * 1000;

const root = process.cwd();
const outDir = join(root, archiveDirName);
const tmpDir = join(root, `${archiveDirName}.tmp`);
const force = process.argv.includes("--force");

async function isFresh(): Promise<boolean> {
  try {
    const info = await stat(join(outDir, archiveIndexFile));
    return Date.now() - info.mtimeMs < FRESH_MS;
  } catch {
    return false;
  }
}

async function fetchArchive(): Promise<Buffer> {
  const local = process.env.ARCHIVE_SOURCE;
  if (local) {
    console.log(`archive: reading ${local}`);
    return readFile(local);
  }
  console.log(`archive: downloading ${ARCHIVE_URL}`);
  const response = await fetch(ARCHIVE_URL);
  if (!response.ok) throw new Error(`Archive download failed: ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function writeInBatches(tasks: (() => Promise<void>)[], size = 64) {
  for (let i = 0; i < tasks.length; i += size) {
    await Promise.all(tasks.slice(i, i + size).map((task) => task()));
  }
}

async function main() {
  if (!force && (await isFresh())) {
    console.log(
      "archive: built within the last day, skipping (use --force to rebuild)",
    );
    return;
  }
  const started = Date.now();
  const gz = await fetchArchive();
  const archive = JSON.parse(gunzipSync(gz).toString("utf8")) as RawEpisodeMap;
  const ids = Object.keys(archive);
  if (ids.length < 1000)
    throw new Error(`Archive looks wrong: only ${ids.length} episodes`);

  await rm(tmpDir, { recursive: true, force: true });
  await mkdir(join(tmpDir, archiveEpisodesDir), { recursive: true });
  await writeInBatches(
    ids.map((id) => async () => {
      const name = episodeFileName(id);
      if (!name) return;
      await writeFile(
        join(tmpDir, archiveEpisodesDir, name),
        gzipSync(JSON.stringify(archive[id])),
      );
    }),
  );
  await writeFile(
    join(tmpDir, archiveIndexFile),
    JSON.stringify(buildArchiveIndex(archive)),
  );

  await rm(outDir, { recursive: true, force: true });
  await rename(tmpDir, outDir);
  console.log(
    `archive: ${ids.length} episodes written to ${archiveDirName}/ in ${Date.now() - started} ms`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
