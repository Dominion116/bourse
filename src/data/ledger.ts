import type { Activity, Amount, Holding, Order, Plan } from './types';

export type Balances = { cash: Amount; plans: Amount; holdings: Holding[] };
type Now = { cash: Amount; holdings: Holding[]; plans: Plan[]; orders: Order[]; activity: Activity[] };

/**
 * Works out what an account held at a past moment by undoing everything that came after it.
 * An order counts from the moment its result is claimed.
 */
export function balancesAt({ cash, holdings, plans, orders, activity }: Now, time: number): Balances {
  const units = new Map(holdings.map((h) => [h.symbol, h.units]));
  let budget = plans.reduce((sum, p) => sum + p.remaining, 0n);
  for (const a of activity) {
    if (a.date <= time) continue;
    cash -= a.cash;
    budget -= a.budget;
    if (a.symbol && a.units) units.set(a.symbol, (units.get(a.symbol) ?? 0n) - a.units);
  }
  for (const o of orders) {
    if (o.state === 'claimed' || o.placedAt <= time) continue;
    if (o.side === 'sell') units.set(o.symbol, (units.get(o.symbol) ?? 0n) + o.amount);
    else if (o.planId) budget += o.amount;
    else cash += o.amount;
  }
  return { cash, plans: budget, holdings: [...units].filter(([, u]) => u > 0n).map(([symbol, u]) => ({ symbol, units: u })) };
}
