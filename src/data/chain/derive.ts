/** Works out orders and activity from an account's onchain history. Nothing here talks to a network. */
import { ONE } from '../amount';
import type { Activity, Amount, Order, Side } from '../types';

/** In the order that AccountHistory.sol declares them. */
export const KINDS = ['deposit', 'join', 'plan-join', 'claim', 'take-back', 'plan-fund', 'plan-return', 'dividend'] as const;
export type Kind = (typeof KINDS)[number];
export type Entry = { kind: Kind; source: string; ref: bigint; at: number; amount: Amount };

/** In the order that BatcherConfidential.sol declares them. */
export const STATES = ['open', 'settling', 'settled', 'canceled'] as const;
/** `rate` is what one unit put in pays out, with 12 decimals. It is zero until the batch settles. */
export type BatchFacts = { id: string; symbol: string; side: Side; state: (typeof STATES)[number]; rate: bigint };

const RATE = 10n ** 12n;
/** Dollars for one share, from a batch's rate. */
export const priceOf = (side: Side, rate: bigint): Amount => (side === 'buy' ? (RATE * ONE) / rate : (rate * ONE) / RATE);

type Lookup = {
  batch(source: string, ref: bigint): BatchFacts;
  /** The asset that a plan buys, or that an asset contract stands for. */
  planSymbol(planId: bigint): string;
  assetSymbol(address: string): string;
};

export function derive(entries: Entry[], look: Lookup): { orders: Order[]; activity: Activity[] } {
  const orders: Order[] = [], activity: Activity[] = [];
  const add = (id: string, date: number, event: Partial<Activity> & Pick<Activity, 'kind'>) => { if (event.cash || event.units || event.budget) activity.push({ id, date, units: 0n, cash: 0n, budget: 0n, ...event }); };
  const batches = new Map<string, Entry[]>();

  for (const [i, e] of entries.entries()) {
    const id = `${e.kind}-${i}`;
    switch (e.kind) {
      case 'deposit': add(id, e.at, { kind: 'deposit', cash: e.amount }); break;
      case 'dividend': add(id, e.at, { kind: 'dividend', symbol: look.assetSymbol(e.source), cash: e.amount }); break;
      case 'plan-fund': add(id, e.at, { kind: 'plan-fund', symbol: look.planSymbol(e.ref), cash: -e.amount, budget: e.amount }); break;
      case 'plan-return': add(id, e.at, { kind: 'plan-return', symbol: look.planSymbol(e.ref), cash: e.amount, budget: -e.amount }); break;
      default: { const key = `${e.source}|${e.ref}`; batches.set(key, [...(batches.get(key) ?? []), e]); }
    }
  }

  for (const all of batches.values()) {
    const { id, symbol, side, state, rate } = look.batch(all[0].source, all[0].ref);
    const paid = all.find((e) => e.kind === 'claim' || e.kind === 'take-back');
    const sum = (kind: Kind) => all.filter((e) => e.kind === kind).reduce((s, e) => s + e.amount, 0n);
    const own = sum('join'), planned = sum('plan-join'), whole = own + planned;
    if (!whole) continue; // An order for zero, such as one from a plan that has run out of money.

    // One claim pays for everything an account has in a batch, so it is divided the way it was put in.
    const price = rate ? priceOf(side, rate) : undefined;
    const total = paid?.kind === 'claim' ? paid.amount : rate ? (whole * rate) / RATE : undefined;
    const forPlan = total === undefined ? undefined : (total * planned) / whole;
    for (const [kind, amount, fill] of [['join', own, total === undefined ? undefined : total - forPlan!], ['plan-join', planned, forPlan]] as const) {
      if (!amount) continue;
      const byPlan = kind === 'plan-join', orderId = byPlan ? `${id}|plan` : id;
      if (paid?.kind === 'take-back') {
        // A plan's order that never traded is paid back to the investor, not to the plan.
        if (byPlan) add(orderId, paid.at, { kind: 'plan-return', symbol, cash: amount, budget: -amount });
        continue;
      }
      orders.push({
        id: orderId, batchId: id, symbol, side, amount, placedAt: all.find((e) => e.kind === kind)!.at, fill, price, ...(byPlan && { planId: 'plan' }),
        state: paid ? 'claimed' : state === 'settled' ? 'ready' : state === 'canceled' ? 'canceled' : 'waiting',
      });
      if (!paid) continue;
      if (side === 'sell') add(orderId, paid.at, { kind: 'sell', symbol, price, units: -amount, cash: fill! });
      else add(orderId, paid.at, { kind: byPlan ? 'plan-buy' : 'buy', symbol, price, units: fill!, ...(byPlan ? { budget: -amount } : { cash: -amount }) });
    }
  }
  return { orders: orders.sort((a, b) => b.placedAt - a.placedAt), activity: activity.sort((a, b) => b.date - a.date) };
}
