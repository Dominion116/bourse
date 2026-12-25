/** Prices of the real tokens on BNB mainnet, from two public sources that need no key. */
import { markets, type MarketSymbol } from './deployment.ts';

export type Prices = Partial<Record<MarketSymbol, bigint>>;
const MAX_AGE = 6 * 3_600;
/** If the two sources are further apart than this, neither is used. */
const MAX_GAP = 0.05;
type Quotes = Partial<Record<MarketSymbol, number>>;

const listed = markets.flatMap((m) => ('mainnet' in m ? [m] : []));

async function json(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response.json() as Promise<Record<string, any>>;
}
const usable = (price: unknown, time: unknown) => typeof price === 'number' && price > 0 && typeof time === 'number' && Date.now() / 1000 - time < MAX_AGE;

async function defillama(): Promise<Quotes> {
  const { coins } = await json(`https://coins.llama.fi/prices/current/${listed.map((m) => `bsc:${m.mainnet}`).join(',')}`);
  return Object.fromEntries(listed.flatMap((m) => { const q = coins?.[`bsc:${m.mainnet}`]; return usable(q?.price, q?.timestamp) ? [[m.symbol, q.price]] : []; }));
}
async function coingecko(): Promise<Quotes> {
  const all = await json(`https://api.coingecko.com/api/v3/simple/price?ids=${listed.map((m) => m.coingecko).join(',')}&vs_currencies=usd&include_last_updated_at=true`);
  return Object.fromEntries(listed.flatMap((m) => { const q = all[m.coingecko]; return usable(q?.usd, q?.last_updated_at) ? [[m.symbol, q.usd]] : []; }));
}

/** Picks one price for each stock, with 6 decimals. A stock with no trustworthy price is left out. */
export function combine(first: Quotes, second: Quotes, warn: (text: string) => void = () => {}): Prices {
  const prices: Prices = {};
  for (const { symbol } of listed) {
    const [a, b] = [first[symbol], second[symbol]];
    if (a && b && Math.abs(a - b) / Math.min(a, b) > MAX_GAP) { warn(`The sources disagree about ${symbol} (${a} and ${b}), so it was skipped.`); continue; }
    const price = a ?? b;
    if (price) prices[symbol] = BigInt(Math.round(price * 1e6)); else warn(`No source has a recent price for ${symbol}.`);
  }
  return prices;
}

export async function fetchPrices(warn: (text: string) => void): Promise<Prices> {
  const [first, second] = await Promise.all([defillama, coingecko].map((source) => source().catch((error: Error) => { warn(`A price source failed: ${error.message}.`); return {}; })));
  return combine(first, second, warn);
}
