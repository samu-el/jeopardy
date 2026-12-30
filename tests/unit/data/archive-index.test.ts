import { describe, expect, it } from "vitest";
import {
  buildArchiveIndex,
  decadeCountsFromIndex,
  pickRandomFromIndex,
  queryIndex,
  themeCountsFromIndex,
} from "@/lib/data/archive-index";
import {
  decadeCounts,
  listEpisodes,
  themeCounts,
  type RawEpisodeMap,
} from "@/lib/data/archive-source";

const clue = (cat: string) => ({ cat, q: "q", a: "a" });
const board = (cat: string) => Array.from({ length: 30 }, () => clue(cat));

const archive: RawEpisodeMap = {
  "1": {
    epNum: "1",
    airDate: "1984-09-10",
    info: "kids",
    jeopardy: [clue("POTENT POTABLES")],
  },
  "2": {
    epNum: "2",
    airDate: "2021-01-01",
    jeopardy: board("SCIENCE"),
    final: [clue("WORLD CAPITALS")],
  },
  "10": {
    epNum: "10",
    airDate: "1999-05-05",
    info: "Tournament of Champions",
    jeopardy: board("SCIENCE"),
    double: board("HISTORY"),
    final: [clue("OPERA")],
  },
};

describe("archive index", () => {
  const index = buildArchiveIndex(archive, new Date("2026-01-01T00:00:00Z"));

  it("keeps one listing per episode with its theme, decade and search text", () => {
    expect(index.version).toBe(1);
    expect(index.builtAt).toBe("2026-01-01T00:00:00.000Z");
    expect(index.episodes.map((e) => e.id).sort()).toEqual(["1", "10", "2"]);
    const toc = index.episodes.find((e) => e.id === "10")!;
    expect(toc.theme).toBe("tournament-of-champions");
    expect(toc.decade).toBe("1990s");
    expect(toc.hasFinal).toBe(true);
    expect(toc.clueCount).toBe(61);
    expect(toc.search).toContain("history");
  });

  it("counts the most-played categories once, at build time", () => {
    expect(index.categories[0]).toEqual({ name: "SCIENCE", count: 60 });
    expect(index.categories.map((c) => c.name)).not.toContain("OPERA");
  });

  it("answers the same list as the full archive does", () => {
    for (const options of [
      {},
      { theme: "kids-week" },
      { decade: "2020s" },
      { query: "capitals" },
      { limit: 1, offset: 1 },
    ]) {
      expect(queryIndex(index.episodes, options)).toEqual(
        listEpisodes(archive, options),
      );
    }
  });

  it("counts themes and decades like the full archive does", () => {
    expect(themeCountsFromIndex(index.episodes)).toEqual(themeCounts(archive));
    expect(decadeCountsFromIndex(index.episodes)).toEqual(decadeCounts(archive));
    expect(decadeCountsFromIndex(index.episodes, "kids-week")).toEqual(
      decadeCounts(archive, "kids-week"),
    );
  });

  it("only deals complete games at random", () => {
    // Episode 1 has one clue and no Final: never dealt.
    const seen = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      seen.add(pickRandomFromIndex(index.episodes, {}, () => i / 20)!);
    }
    expect([...seen].sort()).toEqual(["10", "2"]);
    expect(pickRandomFromIndex(index.episodes, { theme: "kids-week" })).toBeUndefined();
    expect(pickRandomFromIndex(index.episodes, { decade: "1990s" })).toBe("10");
  });
});
