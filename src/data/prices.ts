import { assets, series } from '../lib/sample';
import { toAmount } from './amount';
import type { HistoryPoint } from './types';

export const DAY = 86_400_000;
const DAYS = 90;
const SHAPE: Record<string, [seed: number, drift: number]> = { NVDAon: [8123, 0.8], AAPLon: [2741, 0.4], TSLAon: [5519, -0.3] };

/** The local calendar day, as YYYY-MM-DD. */
export const isoDay = (time: number) => { const d = new Date(time); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Invented daily prices that end at today's example price and match its change since yesterday. */
export function priceHistory(symbol: string): HistoryPoint[] {
  const asset = assets.find((a) => a.symbol === symbol)!;
  const now = Date.now(), shape = SHAPE[symbol];
  const date = (i: number) => isoDay(now - (DAYS - 1 - i) * DAY);
  // The fund has no ups and downs. It gains about 4% a year.
  if (!shape) return Array.from({ length: DAYS }, (_, i) => ({ date: date(i), value: toAmount(asset.price * (1 - (DAYS - 1 - i) * 0.00011)) }));
  const line = series(shape[0], DAYS, shape[1]);
  const yesterday = line[DAYS - 2], before = asset.price / (1 + asset.change / 100);
  return line.map((v, i) => ({ date: date(i), value: toAmount(i === DAYS - 1 ? asset.price : before * (1 + (v - yesterday) / 320)) }));
}
