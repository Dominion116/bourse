import { ONE, toAmount, worth } from './amount';
import { DAY, isoDay, priceHistory } from './prices';
import type { Activity, Amount, ClientBooks, Dividend, Plan } from './types';

type Entry = [daysAgo: number, kind: Activity['kind'] | 'declare', symbol: string, size: number];
/* Every balance in the example is the sum of these events, so the charts, statements and totals all agree. */
const STORY: Entry[] = [
  [84, 'deposit', '', 1000], [84, 'deposit', '', 1000], [83, 'buy', 'NVDAon', 8], [75, 'deposit', '', 1000], [74, 'buy', 'AAPLon', 6],
  [71, 'deposit', '', 1000], [70, 'buy', 'T-bill fund', 1000], [64, 'deposit', '', 1000], [63, 'deposit', '', 1000], [62, 'buy', 'TSLAon', 4],
  [50, 'declare', 'AAPLon', 0.26], [50, 'declare', 'NVDAon', 0.04], [48, 'dividend', '', 0],
  [42, 'deposit', '', 1000], [41, 'buy', 'NVDAon', 5], [33, 'buy', 'AAPLon', 3],
  [24, 'plan-fund', 'NVDAon', 400], [24, 'plan-buy', 'NVDAon', 50], [17, 'plan-buy', 'NVDAon', 50], [12, 'sell', 'TSLAon', 1], [10, 'plan-buy', 'NVDAon', 50],
  [4, 'declare', 'AAPLon', 0.26], [4, 'declare', 'NVDAon', 0.04], [3, 'plan-buy', 'NVDAon', 50],
];
const PLAN = { amount: 50, nextIn: 4 };

export function buildExample(now: number, spread: number) {
  const prices = new Map<string, Map<string, Amount>>();
  const priceAt = (symbol: string, time: number) => {
    if (!prices.has(symbol)) prices.set(symbol, new Map(priceHistory(symbol).map((p) => [p.date, p.value])));
    return prices.get(symbol)!.get(isoDay(time))!;
  };
  const units = new Map<string, Amount>(), due = new Map<string, Amount>();
  const activity: Activity[] = [], dividends: Dividend[] = [];
  let cash = 0n, budget = 0n;

  STORY.forEach(([days, kind, symbol, size], i) => {
    // Events on the same day are an hour apart, and the first one is always in the past.
    const date = now - days * DAY + (i % 3) * 3_600_000;
    const add = (event: Partial<Activity>) => {
      const full: Activity = { id: `example-${now}-${activity.length}`, date, kind: kind as Activity['kind'], units: 0n, cash: 0n, budget: 0n, ...event };
      activity.push(full);
      cash += full.cash;
      budget += full.budget;
      if (full.symbol && full.units) units.set(full.symbol, (units.get(full.symbol) ?? 0n) + full.units);
    };
    const rate = (sell: boolean) => worth(priceAt(symbol, date), toAmount(sell ? 1 - spread : 1 + spread));
    const amount = toAmount(size);
    if (kind === 'deposit') add({ cash: amount });
    else if (kind === 'buy') add({ symbol, price: rate(false), units: amount, cash: -worth(amount, rate(false)) });
    else if (kind === 'sell') add({ symbol, price: rate(true), units: -amount, cash: worth(amount, rate(true)) });
    else if (kind === 'plan-fund') add({ symbol, cash: -amount, budget: amount });
    else if (kind === 'plan-buy') add({ symbol, price: rate(false), units: (amount * ONE) / rate(false), budget: -amount });
    else if (kind === 'declare') { dividends.push({ symbol, rate: amount, date }); due.set(symbol, (due.get(symbol) ?? 0n) + worth(units.get(symbol) ?? 0n, amount)); }
    else { due.forEach((owed, s) => add({ symbol: s, cash: owed })); due.clear(); }
  });
  const order = ['NVDAon', 'AAPLon', 'TSLAon', 'T-bill fund'];
  const plan: Plan = { id: `example-${now}-plan`, symbol: 'NVDAon', every: 'week', amount: toAmount(PLAN.amount), remaining: budget, nextRun: now + PLAN.nextIn * DAY, paused: false };
  return { cash, holdings: order.map((symbol) => ({ symbol, units: units.get(symbol)! })), due: [...due].map(([symbol, owed]) => ({ symbol, owed })), dividends, activity: activity.reverse(), plan };
}

const books = (cash: number, holdings: [string, number][], owed: number, received: number): ClientBooks => ({ cash: toAmount(cash), holdings: holdings.map(([symbol, n]) => ({ symbol, units: toAmount(n) })), owed: toAmount(owed), received: toAmount(received) });
/** Two invented people for the accountant's view. */
export const exampleClients: { address: string; days: number; books: ClientBooks }[] = [
  { address: '0x4b1f9c27d05e8a63b7c2f41d9e60a85c3d72e914', days: 41, books: books(1204.55, [['NVDAon', 21.4], ['AAPLon', 8], ['T-bill fund', 2500]], 2.94, 18.36) },
  { address: '0xd83a06e51c9f47b2806ed4a15bc7f3902e6d5a18', days: 9, books: books(318.1, [['TSLAon', 6.25], ['T-bill fund', 900]], 0, 0) },
];
