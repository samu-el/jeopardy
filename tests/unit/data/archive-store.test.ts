import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildArchiveIndex } from "@/lib/data/archive-index";
import {
  archiveEpisodesDir,
  archiveIndexFile,
  createArchiveStore,
  episodeFileName,
} from "@/lib/data/archive-store";
import type { RawEpisodeMap } from "@/lib/data/archive-source";

const archive: RawEpisodeMap = {
  "7": {
    epNum: "7",
    airDate: "1990-01-01",
    jeopardy: [{ cat: "SCIENCE", q: "q", a: "a" }],
  },
};

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "jeopardy-archive-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

async function layOut() {
  await mkdir(join(root, archiveEpisodesDir), { recursive: true });
  await writeFile(
    join(root, archiveIndexFile),
    JSON.stringify(buildArchiveIndex(archive)),
  );
  await writeFile(
    join(root, archiveEpisodesDir, episodeFileName("7")),
    gzipSync(JSON.stringify(archive["7"])),
  );
}

describe("archive store", () => {
  it("reads the index and one episode from the built files", async () => {
    await layOut();
    const store = createArchiveStore(root);
    const index = await store.readIndex();
    expect(index?.episodes.map((e) => e.id)).toEqual(["7"]);
    expect(await store.readEpisode("7")).toEqual(archive["7"]);
    // Built, but no such episode: the caller should answer not-found.
    expect(await store.readEpisode("8")).toBeNull();
  });

  it("tells a missing store from a missing episode", async () => {
    const store = createArchiveStore(join(root, "never-built"));
    expect(await store.readIndex()).toBeNull();
    expect(await store.readEpisode("7")).toBeUndefined();
  });

  it("never maps an id onto a path outside the episodes folder", async () => {
    await layOut();
    const store = createArchiveStore(root);
    expect(episodeFileName("../index")).toBe("");
    expect(await store.readEpisode("../index")).toBeNull();
  });
});
