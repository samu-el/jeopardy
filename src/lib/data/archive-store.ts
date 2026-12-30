import { promises as fs } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { ArchiveIndex } from "./archive-index";
import type { RawEpisode } from "./archive-source";

/**
 * The archive as `scripts/build-archive.ts` lays it out: an index, and one
 * gzipped JSON file per episode. Built before `next build` and traced into
 * the API functions, so a request reads a few kilobytes instead of parsing
 * the whole archive.
 */
export const archiveDirName = ".archive";
export const archiveIndexFile = "index.json";
export const archiveEpisodesDir = "episodes";

export function episodeFileName(id: string): string {
  // Ids are episode numbers; anything else never maps onto a file.
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return "";
  return `${id}.json.gz`;
}

export interface ArchiveStore {
  /** The index, or null when the archive was never built here. */
  readIndex(): Promise<ArchiveIndex | null>;
  /** One episode's clues; null when it's not there, undefined when the store isn't. */
  readEpisode(id: string): Promise<RawEpisode | null | undefined>;
}

export function createArchiveStore(
  root = join(process.cwd(), archiveDirName),
): ArchiveStore {
  let index: ArchiveIndex | null | undefined;
  let loading: Promise<ArchiveIndex | null> | null = null;

  async function readIndex(): Promise<ArchiveIndex | null> {
    if (index !== undefined) return index;
    if (loading) return loading;
    loading = (async () => {
      try {
        const text = await fs.readFile(join(root, archiveIndexFile), "utf8");
        const parsed = JSON.parse(text) as ArchiveIndex;
        index = parsed.version === 1 && Array.isArray(parsed.episodes) ? parsed : null;
      } catch {
        index = null;
      }
      return index;
    })().finally(() => {
      loading = null;
    });
    return loading;
  }

  async function readEpisode(id: string): Promise<RawEpisode | null | undefined> {
    const name = episodeFileName(id);
    if (!name) return null;
    try {
      const buf = await fs.readFile(join(root, archiveEpisodesDir, name));
      return JSON.parse(gunzipSync(buf).toString("utf8")) as RawEpisode;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      // No file for this id: either there's no such episode, or no store at all.
      return (await readIndex()) ? null : undefined;
    }
  }

  return { readIndex, readEpisode };
}
