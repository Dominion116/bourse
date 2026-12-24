import { plain, worth } from '../data/amount';
import { balancesAt } from '../data/ledger';
import { isoDay } from '../data/prices';
import type { Activity, ActivityKind, HistoryPoint } from '../data/types';
import type { Books } from './store';

export type Parts = { trades: boolean; dividends: boolean; money: boolean; holdings: boolean };
export type Line = [date: string, record: string, asset: string, units: string, price: string, dollars: string];
export const HEADINGS = ['Date', 'Record', 'Asset', 'Units', 'Price in USD', 'Amount in USD'];

const NAMES: Record<ActivityKind, [part: keyof Parts, name: string]> = {
  buy: ['trades', 'Bought'], sell: ['trades', 'Sold'], 'plan-buy': ['trades', 'Bought by a plan'], dividend: ['dividends', 'Dividend received'],
  deposit: ['money', 'Test dollars added'], 'plan-fund': ['money', 'Moved into a plan'], 'plan-return': ['money', 'Returned from a plan'],
};
const mock = (symbol: string) => `${symbol} (testnet mock)`;
const size = (n: bigint) => plain(n < 0n ? -n : n);
/** Dollars are rounded to the cent. Units keep all six decimals. */
const cents = (n: bigint) => { const a = n < 0n ? -n : n, c = (a + 5000n) / 10000n; return `${c / 100n}.${String(c % 100n).padStart(2, '0')}`; };

/** Builds a statement for whole days, from the first one to the last one, both included. */
export function buildStatement(books: Books, prices: Record<string, HistoryPoint[]>, from: string, to: string, parts: Parts): Line[] {
  const inside = (a: Activity) => { const d = isoDay(a.date); return d >= from && d <= to && parts[NAMES[a.kind][0]]; };
  const lines = [...books.activity].reverse().filter(inside).map((a): Line => [
    isoDay(a.date), NAMES[a.kind][1], a.kind === 'deposit' ? 'cUSD' : mock(a.symbol!), a.units ? size(a.units) : '', a.price ? size(a.price) : '', cents(a.cash || a.budget),
  ]);
  if (!parts.holdings) return lines;
  const end = balancesAt({ ...books, ...books.portfolio }, new Date(`${to}T23:59:59.999`).getTime());
  for (const h of end.holdings) {
    const price = prices[h.symbol]?.find((p) => p.date === to)?.value;
    lines.push([to, 'Held at the end', mock(h.symbol), size(h.units), price ? size(price) : '', price ? cents(worth(h.units, price)) : '']);
  }
  lines.push([to, 'Cash at the end', 'cUSD', '', '', cents(end.cash)]);
  if (end.plans) lines.push([to, 'Set aside in plans at the end', 'cUSD', '', '', cents(end.plans)]);
  return lines;
}
const cell = (text: string) => (/[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);
export const toCsv = (lines: Line[]) => [HEADINGS, ...lines].map((l) => l.map(cell).join(',')).join('\r\n') + '\r\n';
