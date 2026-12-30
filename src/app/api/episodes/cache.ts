/**
 * The archive changes about once a day and every visitor asks it the same
 * things, so the CDN holds those answers for a day and serves them stale
 * for a week while it fetches a fresh one. Only what is answered from the
 * archive is marked this way: errors keep Next's no-store default, and a
 * random pick is explicitly never cached.
 */
export const cacheableFor = "public, s-maxage=86400, stale-while-revalidate=604800";

export function cacheable(body: unknown): Response {
  return Response.json(body, { headers: { "Cache-Control": cacheableFor } });
}

export function uncacheable(body: unknown): Response {
  return Response.json(body, { headers: { "Cache-Control": "private, no-store" } });
}
