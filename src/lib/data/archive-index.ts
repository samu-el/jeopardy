import type { EpisodeListing } from "./contracts";
import {
  classifyDecade,
  classifyTheme,
  popularCategories,
  searchText,
  type RawEpisode,
  type RawEpisodeMap,
} from "./archive-source";

/**
 * The archive, reduced to what the picker asks about.
 *
 * The full archive is 96 MB of JSON and takes a second and a third of a
 * gigabyte to parse. Everything the list, the counts and the category chips
 * need fits in 3 MB: one entry per episode with its listing fields and the
 * text a search looks through. The clues themselves stay out, one file per
 * episode, read only when a game is dealt.
 */
export interface ArchiveIndexEntry extends EpisodeListing {
  decade?: string;
  /** What a search matches against: number, date, event tag, category names. */
  search: string;
}

export interface ArchiveIndex {
  version: 1;
  builtAt: string;
  episodes: ArchiveIndexEntry[];
  /** The most-played categories, counted once at build time. */
  categories: { name: string; count: number }[];
}

export interface ListQuery {
  theme?: string;
  decade?: string;
  query?: string;
  limit?: number;
  offset?: number;
}

/** How many categories the index keeps; the route caps requests at 200. */
export const indexedCategoryLimit = 200;

export function toIndexEntry(id: string, episode: RawEpisode): ArchiveIndexEntry {
  return {
    id,
    number: episode.epNum,
    airDate: episode.airDate,
    info: episode.info,
    theme: classifyTheme(episode.info),
    decade: classifyDecade(episode.airDate),
    hasFinal: Boolean(episode.final?.length),
    clueCount:
      (episode.jeopardy?.length ?? 0) +
      (episode.double?.length ?? 0) +
      (episode.triple?.length ?? 0) +
      (episode.final?.length ?? 0),
    search: searchText(episode),
  };
}

export function buildArchiveIndex(
  archive: RawEpisodeMap,
  builtAt = new Date(),
): ArchiveIndex {
  return {
    version: 1,
    builtAt: builtAt.toISOString(),
    episodes: Object.entries(archive).map(([id, episode]) => toIndexEntry(id, episode)),
    categories: popularCategories(archive, indexedCategoryLimit),
  };
}

function wanted(value: string | undefined): string | undefined {
  return value && value !== "all" ? value : undefined;
}

/** Newest first, filtered and paged: the shape the picker's list shows. */
export function queryIndex(
  entries: ArchiveIndexEntry[],
  options: ListQuery = {},
): { total: number; episodes: EpisodeListing[] } {
  const term = options.query?.trim().toLowerCase();
  const theme = wanted(options.theme);
  const decade = wanted(options.decade);
  const matched = entries.filter(
    (entry) =>
      (!theme || entry.theme === theme) &&
      (!decade || entry.decade === decade) &&
      (!term || entry.search.includes(term)),
  );
  matched.sort((a, b) => Number(b.number) - Number(a.number));
  const offset = options.offset ?? 0;
  const limit = options.limit ?? 50;
  return {
    total: matched.length,
    episodes: matched.slice(offset, offset + limit).map(toListing),
  };
}

function toListing(entry: ArchiveIndexEntry): EpisodeListing {
  return {
    id: entry.id,
    number: entry.number,
    airDate: entry.airDate,
    info: entry.info,
    theme: entry.theme,
    hasFinal: entry.hasFinal,
    clueCount: entry.clueCount,
  };
}

export function themeCountsFromIndex(
  entries: ArchiveIndexEntry[],
): Record<string, number> {
  const counts: Record<string, number> = { all: 0 };
  for (const entry of entries) {
    counts[entry.theme] = (counts[entry.theme] ?? 0) + 1;
    counts.all += 1;
  }
  return counts;
}

/** Episodes per decade, optionally within one theme so the chips never lead nowhere. */
export function decadeCountsFromIndex(
  entries: ArchiveIndexEntry[],
  theme?: string,
): Record<string, number> {
  const counts: Record<string, number> = { all: 0 };
  const themeFilter = wanted(theme);
  for (const entry of entries) {
    if (themeFilter && entry.theme !== themeFilter) continue;
    if (!entry.decade) continue;
    counts[entry.decade] = (counts[entry.decade] ?? 0) + 1;
    counts.all += 1;
  }
  return counts;
}

/** A complete game: a Final and at least one round's worth of clues. */
export function isPlayable(entry: EpisodeListing): boolean {
  return entry.hasFinal && entry.clueCount > 20;
}

/** The id of a random playable episode matching the filters, or undefined. */
export function pickRandomFromIndex(
  entries: ArchiveIndexEntry[],
  options: { theme?: string; decade?: string } = {},
  random: () => number = Math.random,
): string | undefined {
  const theme = wanted(options.theme);
  const decade = wanted(options.decade);
  const playable = entries.filter(
    (entry) =>
      isPlayable(entry) &&
      (!theme || entry.theme === theme) &&
      (!decade || entry.decade === decade),
  );
  if (playable.length === 0) return undefined;
  return playable[Math.floor(random() * playable.length)].id;
}
