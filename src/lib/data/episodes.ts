import {
  buildArchiveIndex,
  decadeCountsFromIndex,
  pickRandomFromIndex,
  queryIndex,
  themeCountsFromIndex,
  type ArchiveIndex,
  type ListQuery,
} from "./archive-index";
import { createArchiveStore } from "./archive-store";
import { loadArchive, shapeEpisode, type RawEpisode } from "./archive-source";
import type { ArchivedEpisodeInput, EpisodeListing } from "./contracts";

/**
 * What the episode routes ask for, answered from the built archive when
 * there is one (`bun run archive:build`), and from the full archive, loaded
 * the old way, when there isn't: a dev server that never ran the build step
 * still works, it just pays the parse.
 */
const store = createArchiveStore();

let derived: Promise<ArchiveIndex> | null = null;

async function index(): Promise<ArchiveIndex> {
  const built = await store.readIndex();
  if (built) return built;
  // Without the built files, derive the same index from the whole archive,
  // once per process, so the queries have one code path.
  derived ??= loadArchive()
    .then((archive) => buildArchiveIndex(archive))
    .catch((error) => {
      derived = null;
      throw error;
    });
  return derived;
}

async function rawEpisode(id: string): Promise<RawEpisode | null> {
  const fromStore = await store.readEpisode(id);
  if (fromStore !== undefined) return fromStore;
  const archive = await loadArchive();
  return archive[id] ?? null;
}

export async function listArchiveEpisodes(
  options: ListQuery,
): Promise<{ total: number; episodes: EpisodeListing[] }> {
  return queryIndex((await index()).episodes, options);
}

export async function archiveTotal(): Promise<number> {
  return (await index()).episodes.length;
}

export async function archiveThemeCounts(): Promise<Record<string, number>> {
  return themeCountsFromIndex((await index()).episodes);
}

export async function archiveDecadeCounts(
  theme?: string,
): Promise<Record<string, number>> {
  return decadeCountsFromIndex((await index()).episodes, theme);
}

export async function archiveCategories(
  limit: number,
): Promise<{ name: string; count: number }[]> {
  return (await index()).categories.slice(0, limit);
}

export async function archiveEpisode(
  id: string,
): Promise<{ id: string; episode: ArchivedEpisodeInput } | undefined> {
  const raw = await rawEpisode(id);
  return raw ? { id, episode: shapeEpisode(raw) } : undefined;
}

export async function randomArchiveEpisode(options: {
  theme?: string;
  decade?: string;
}): Promise<{ id: string; episode: ArchivedEpisodeInput } | undefined> {
  const id = pickRandomFromIndex((await index()).episodes, options);
  return id ? archiveEpisode(id) : undefined;
}
