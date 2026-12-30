import { archiveEpisode } from "@/lib/data/episodes";
import { fixtureEpisode } from "@/lib/data/fixture-episode";
import { cacheable } from "../cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const url = new URL(request.url);
  if (url.searchParams.get("fixture") === "1" || process.env.NODE_ENV === "test") {
    return cacheable({ id, episode: fixtureEpisode });
  }
  try {
    const found = await archiveEpisode(id);
    if (!found) {
      return Response.json({ error: "not-found" }, { status: 404 });
    }
    return cacheable(found);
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
