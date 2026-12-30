import { describe, expect, it } from "vitest";
import { GET as list } from "@/app/api/episodes/route";
import { GET as byId } from "@/app/api/episodes/[id]/route";
import { cacheableFor } from "@/app/api/episodes/cache";

// Under test the routes answer from the bundled fixture, which is enough to
// see which answers the CDN may keep and which it must not.
const ask = (query: string) =>
  list(new Request(`http://jeopardy.test/api/episodes?${query}`));

describe("episode routes and the CDN", () => {
  it("lets the CDN hold the answers everyone asks for", async () => {
    for (const query of ["mode=stats", "mode=themes", "mode=decades", "mode=list"]) {
      const response = await ask(query);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe(cacheableFor);
    }
    const episode = await byId(new Request("http://jeopardy.test/api/episodes/1"), {
      params: Promise.resolve({ id: "1" }),
    });
    expect(episode.headers.get("cache-control")).toBe(cacheableFor);
  });

  it("never lets a random pick be cached", async () => {
    const response = await ask("mode=random");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});
