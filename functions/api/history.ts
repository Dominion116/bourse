import { fetchDailyPrices } from '../../onchain/lib/prices.ts';

const HOUR = 3600;
type Context = { request: Request; waitUntil(work: Promise<unknown>): void };

/** GET /api/history returns daily prices of the real tokens, for the charts. Cloudflare keeps the answer for an hour. */
export async function onRequestGet({ request, waitUntil }: Context): Promise<Response> {
  const cache = (caches as unknown as { default: Cache }).default, key = new Request(new URL(request.url).origin + '/api/history');
  const kept = await cache.match(key);
  if (kept) return kept;
  const prices = await fetchDailyPrices(), found = Object.keys(prices).length;
  const headers = { 'content-type': 'application/json', 'cache-control': found ? `public, max-age=${HOUR}` : 'no-store' };
  const answer = new Response(JSON.stringify(found ? prices : { error: 'Past prices are not available at the moment.' }), { status: found ? 200 : 502, headers });
  if (found) waitUntil(cache.put(key, answer.clone()));
  return answer;
}
