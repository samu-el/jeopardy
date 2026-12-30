import {
  archiveCategories,
  archiveDecadeCounts,
  archiveThemeCounts,
  archiveTotal,
  listArchiveEpisodes,
  randomArchiveEpisode,
} from "@/lib/data/episodes";
import { fixtureEpisode } from "@/lib/data/fixture-episode";
import { cacheable, uncacheable } from "./cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function shouldUseFixture(url: URL): boolean {
  if (url.searchParams.get("fixture") === "1") return true;
  if (process.env.NODE_ENV === "test") return true;
  return false;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") ?? "list";
  if (shouldUseFixture(url)) {
    if (mode === "stats") return cacheable({ total: 1 });
    if (mode === "themes") return cacheable({ counts: { all: 1, standard: 1 } });
    if (mode === "decades") return cacheable({ counts: { all: 1, "2020s": 1 } });
    if (mode === "random" || mode === "list") {
      const episodes = [
        {
          id: fixtureEpisode.epNum ?? "0",
          number: fixtureEpisode.epNum ?? "0",
          airDate: fixtureEpisode.airDate,
          info: fixtureEpisode.info,
          theme: "standard",
          hasFinal: Boolean(fixtureEpisode.final?.length),
          clueCount:
            (fixtureEpisode.jeopardy?.length ?? 0) +
            (fixtureEpisode.final?.length ?? 0),
        },
      ];
      if (mode === "random") {
        return uncacheable({
          id: fixtureEpisode.epNum ?? "0",
          episode: fixtureEpisode,
        });
      }
      return cacheable({ total: 1, episodes });
    }
  }
  try {
    if (mode === "random") {
      const theme = url.searchParams.get("theme") ?? undefined;
      const decade = url.searchParams.get("decade") ?? undefined;
      const random = await randomArchiveEpisode({ theme, decade });
      if (!random) {
        return Response.json({ error: "no-episode" }, { status: 404 });
      }
      // A different answer every time: never held by a cache.
      return uncacheable(random);
    }
    if (mode === "stats") {
      return cacheable({ total: await archiveTotal() });
    }
    if (mode === "themes") {
      return cacheable({ counts: await archiveThemeCounts() });
    }
    if (mode === "decades") {
      const theme = url.searchParams.get("theme") ?? undefined;
      return cacheable({ counts: await archiveDecadeCounts(theme) });
    }
    if (mode === "categories") {
      const limit = Math.min(200, Number(url.searchParams.get("limit") ?? 80));
      return cacheable({ categories: await archiveCategories(limit) });
    }
    const theme = url.searchParams.get("theme") ?? undefined;
    const decade = url.searchParams.get("decade") ?? undefined;
    const query = url.searchParams.get("q") ?? undefined;
    const limit = Math.min(200, Number(url.searchParams.get("limit") ?? 50));
    const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0));
    return cacheable(
      await listArchiveEpisodes({ theme, decade, query, limit, offset }),
    );
  } catch (error) {
    return Response.json(
      {
        error: "archive-unavailable",
        message: String((error as Error)?.message ?? error),
      },
      { status: 502 },
    );
  }
}
