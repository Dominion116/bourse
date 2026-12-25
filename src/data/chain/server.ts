import { DataError } from '../types';
import type { Server } from './data';

const OFFLINE = 'We could not reach Bourse. Check your connection, then try again.';

/** The website's own functions. They get an address, and for the identity check a country and a date of birth. */
async function ask<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try { response = await fetch(path, { ...(body !== undefined && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), signal: AbortSignal.timeout(30_000) }); } catch { throw new DataError(OFFLINE); }
  const answer = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok || !answer) throw new DataError(answer?.error ?? OFFLINE);
  return answer;
}
export const website: Server = {
  attest: ({ address, country, birthDate }) => ask('/api/attest', { address, country, birthDate }),
  gas: (address) => ask('/api/gas', { address }),
  history: () => ask('/api/history'),
};
