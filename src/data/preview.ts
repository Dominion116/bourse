import { assets } from '../lib/sample';
import { ONE, formatUsd, reached, toAmount, tokenName, worth } from './amount';
import { worthByDay } from './ledger';
import { buildExample, exampleClients } from './example';
import { DAY, isoDay, priceHistory } from './prices';
import {
  DataError, type Account, type Activity, type Amount, type Batch, type BourseData, type Client, type Dividend, type Every, type FundingStep, type Holding,
  type LimitCheck, type LimitOrder, type LimitStep, type NewLimit, type NewPlan, type Order, type OrderStep, type Plan, type Portfolio, type PublicRecord, type Quote, type Session, type SettleStep, type Side,
} from './types';

const KEY = 'bourse-preview';
/** Stands in for the keeper, which settles any batch that nobody settled by hand. */
const KEEPER_DELAY = 60_000;
const EVERY_NAME: Record<Every, string> = { week: 'every week', fortnight: 'every two weeks', month: 'every month' };

type Saved = {
  session: Session | null; verified: boolean; onboarded: boolean;
  cash: Amount; holdings: Holding[]; due: { symbol: string; owed: Amount }[]; dividends: Dividend[];
  orders: Order[]; activity: Activity[]; plans: Plan[]; limits: LimitOrder[];
  /** When the current run of batches began, for each asset and side. It moves when a batch settles early. */
  starts: Record<string, number>;
  settled: Record<string, { investors: number; total: Amount }>;
  accountant: Client | null; clients: Client[];
};
const blank = (): Saved => ({ session: null, verified: false, onboarded: false, cash: 0n, holdings: [], due: [], dividends: [], orders: [], activity: [], plans: [], limits: [], starts: {}, settled: {}, accountant: null, clients: [] });

const write = (saved: Saved) => JSON.stringify(saved, (_, v) => (typeof v === 'bigint' ? `${v}n` : v));
function load(): Saved {
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? '{}', (_, v) => (typeof v === 'string' && /^-?\d+n$/.test(v) ? BigInt(v.slice(0, -1)) : v));
    // The first preview kept balances without a history. Those accounts keep their sign-in and cash, and start again from there.
    if (!old.activity) return { ...blank(), session: old.session ?? null, verified: !!old.verified, onboarded: !!old.onboarded, cash: BigInt(old.cash ?? 0) };
    return { ...blank(), ...old };
  } catch { return blank(); }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/**
 * Two switches for trying things out:
 *   ?fail=code, wallet, identity, money, decrypt, order, settle, claim, plan, limit or share shows that error once.
 *   ?batch=alone leaves you on your own in the first batch, and ?batch=busy fills every batch.
 */
const params = new URLSearchParams(location.search);
const failing = new Set(params.getAll('fail'));
const maybeFail = (name: string, message: string) => { if (failing.delete(name)) throw new DataError(message); };
const crowd = params.get('batch');
const opened = Date.now();

const hex = (length: number) => [...crypto.getRandomValues(new Uint8Array(length))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** Repeatable numbers from 0 to 1, so a batch or a handle looks the same every time it is read. */
function seeded(text: string) {
  let s = 2166136261;
  for (const c of text) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  return () => { s = Math.imul(s ^ (s >>> 15), 2246822507); s = Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; };
}
const handleFor = (text: string) => { const next = seeded(text); return `0x${Array.from({ length: 64 }, () => Math.floor(next() * 16).toString(16)).join('')}`; };
const isAddress = (text: string) => /^0x[0-9a-f]{40}$/i.test(text) && !/^0x0{40}$/.test(text);

const priceOn = (symbol: string, time: number) => { const all = priceHistory(symbol); return (all.find((p) => p.date === isoDay(time)) ?? all[0]).value; };
function nextRun(from: number, every: Every) {
  if (every !== 'month') return from + (every === 'week' ? 7 : 14) * DAY;
  const d = new Date(from), day = d.getDate();
  d.setMonth(d.getMonth() + 1);
  if (d.getDate() !== day) d.setDate(0); // The next month is shorter, so use its last day.
  return d.getTime();
}

type Ethereum = { request(args: { method: string }): Promise<unknown> };

class PreviewData implements BourseData {
  readonly preview = true;
  readonly fundingLimit = toAmount(1000);
  readonly rules = { minInvestors: 3, windowMs: 180_000, spread: 0.001 };
  readonly emailSignIn = true;
  readonly pollEvery = 1000;
  prepare() { /* Nothing is encrypted here. */ }
  private saved = load();
  private snapshot = this.read();
  private listeners = new Set<() => void>();

  private read(): Account { const { session, verified, onboarded } = this.saved; return { session, verified, onboarded }; }
  private save(change: Partial<Saved>) {
    this.saved = { ...this.saved, ...change };
    try { localStorage.setItem(KEY, write(this.saved)); } catch { /* Private windows can refuse storage. The account then lasts until the tab closes. */ }
    const next = this.read(), now = this.snapshot;
    if (next.session === now.session && next.verified === now.verified && next.onboarded === now.onboarded) return;
    this.snapshot = next;
    this.listeners.forEach((l) => l());
  }
  private log(event: Partial<Activity> & Pick<Activity, 'kind'>): Activity { return { id: hex(8), date: Date.now(), units: 0n, cash: 0n, budget: 0n, ...event }; }
  private addUnits(symbol: string, change: Amount): Holding[] {
    const had = this.saved.holdings.find((h) => h.symbol === symbol)?.units ?? 0n;
    const rest = this.saved.holdings.filter((h) => h.symbol !== symbol);
    const all = had + change > 0n ? [...rest, { symbol, units: had + change }] : rest;
    return assets.flatMap((a) => all.filter((h) => h.symbol === a.symbol));
  }

  getAccount = () => this.snapshot;
  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };

  /* ---------- Opening an account ---------- */
  async sendCode() { await wait(700); maybeFail('code', 'We could not send the code. Check your connection, then try again.'); }
  async confirmCode(email: string, code: string) {
    await wait(700);
    if (!/^\d{6}$/.test(code)) throw new DataError('That code does not match. Check the six digits and try again.');
    this.save({ session: { address: `0x${hex(20)}`, method: 'email', email } });
  }
  async connectWallet() {
    maybeFail('wallet', 'Your wallet did not answer. Open it, then try again.');
    const wallet = (window as { ethereum?: Ethereum }).ethereum;
    if (!wallet) throw new DataError('We did not find a wallet in this browser. You can use your email instead.');
    let accounts: unknown;
    try { accounts = await wallet.request({ method: 'eth_requestAccounts' }); } catch { throw new DataError('The request was declined in your wallet. You can try again or use your email.'); }
    const address = Array.isArray(accounts) ? accounts[0] : undefined;
    if (typeof address !== 'string') throw new DataError('Your wallet did not share an address. Unlock it, then try again.');
    this.save({ session: { address, method: 'wallet' } });
  }
  async useTestUser() { await wait(400); this.save({ session: { address: `0x${hex(20)}`, method: 'test' } }); }
  async signOut() { this.save(blank()); }

  /** The details are checked by the form and then dropped. The preview never stores or sends them. */
  async verifyIdentity() {
    await wait(1100);
    maybeFail('identity', 'We could not finish the check. Your details are still here, so you can try again.');
    this.save({ verified: true });
  }
  async addMoney(amount: Amount, onStep: (s: FundingStep) => void) {
    if (amount > this.fundingLimit) throw new DataError('That is more than one request can add.');
    onStep('gas'); await wait(600);
    onStep('sending'); await wait(800);
    maybeFail('money', 'The test dollars did not arrive, and nothing was added. You can try again now.');
    onStep('encrypting'); await wait(900);
    this.save({ cash: this.saved.cash + amount, activity: [this.log({ kind: 'deposit', cash: amount }), ...this.saved.activity] });
  }
  async finishOnboarding() { this.save({ onboarded: true }); }

  /* ---------- Prices and balances ---------- */
  async getQuotes(): Promise<Record<string, Quote>> {
    return Object.fromEntries(assets.map((a) => [a.symbol, { price: toAmount(a.price), change: a.change }]));
  }
  async getPriceHistory(symbol: string) { return priceHistory(symbol); }
  async decryptPortfolio(): Promise<Portfolio> {
    await wait(900);
    maybeFail('decrypt', 'We could not decrypt your balances. Your money has not moved, and you can try again now.');
    this.catchUp();
    const { cash, holdings, due, activity } = this.saved;
    const received = activity.reduce((sum, a) => (a.kind === 'dividend' ? sum + a.cash : sum), 0n);
    return { cash, holdings, dividends: { owed: due.reduce((sum, d) => sum + d.owed, 0n), received, bySymbol: due }, history: worthByDay(this.saved, Object.fromEntries(assets.map((a) => [a.symbol, priceHistory(a.symbol)]))) };
  }

  /* ---------- Batches and orders ---------- */
  private startOf(symbol: string, side: Side, time: number) {
    const w = this.rules.windowMs, key = `${symbol}|${side}`;
    const base = this.saved.starts[key] ?? Math.floor(seeded(key)() * w);
    return base + Math.floor((time - base) / w) * w;
  }
  private batch(id: string, time = Date.now()): Batch & { closesAt: number } {
    const [symbol, side, start] = id.split('|') as [string, Side, string];
    const closesAt = Number(start) + this.rules.windowMs;
    const joined = this.saved.orders.some((o) => o.batchId === id);
    const settled = this.saved.settled[id];
    return { id, symbol, side, joined, closesAt, state: settled ? 'settled' : 'open', investors: settled?.investors ?? this.others(id, time).length + (joined ? 1 : 0), total: settled?.total };
  }
  /** The other investors who have joined a batch by a given moment, and what each one put in. */
  private others(id: string, time: number): Amount[] {
    const [symbol, side, start] = id.split('|'), next = seeded(id), w = this.rules.windowMs;
    const alone = crowd === 'alone' && Number(start) <= opened;
    const count = alone ? 0 : crowd ? 4 : Math.floor(next() * 5);
    return Array.from({ length: count }, () => ({ at: Number(start) + (crowd ? 0 : next() * w * 0.8), dollars: toAmount(Math.round(80 + next() * 1900)) }))
      .filter((o) => o.at <= time)
      .map((o) => (side === 'buy' ? o.dollars : (o.dollars * ONE) / priceOn(symbol, time)));
  }
  private settle(id: string, time: number) {
    const { symbol, side } = this.batch(id), price = priceOn(symbol, time);
    // The spread is public. Buyers pay slightly more than the board price and sellers get slightly less.
    const rate = (price * toAmount(side === 'buy' ? 1 + this.rules.spread : 1 - this.rules.spread)) / ONE;
    const mine = this.saved.orders.filter((o) => o.batchId === id);
    const others = this.others(id, time);
    this.save({
      settled: { ...this.saved.settled, [id]: { investors: others.length + 1, total: [...others, ...mine.map((o) => o.amount)].reduce((a, b) => a + b, 0n) } },
      orders: this.saved.orders.map((o) => (o.batchId === id ? { ...o, state: 'ready', price: rate, fill: side === 'buy' ? (o.amount * ONE) / rate : (o.amount * rate) / ONE } : o)),
    });
  }
  /** Does what the keeper would have done since the last visit: runs the plans that are due and settles the batches that have closed. */
  private catchUp() {
    const now = Date.now();
    for (const plan of this.saved.plans) {
      let { remaining, nextRun: due } = plan;
      if (plan.paused || due > now) continue;
      const orders: Order[] = [];
      for (; due <= now; due = nextRun(due, plan.every)) {
        const spend = plan.amount < remaining ? plan.amount : remaining;
        remaining -= spend;
        if (spend) orders.push({ id: hex(8), batchId: `${plan.symbol}|buy|${this.startOf(plan.symbol, 'buy', due)}`, symbol: plan.symbol, side: 'buy', amount: spend, placedAt: due, state: 'waiting', planId: plan.id });
      }
      this.save({ plans: this.saved.plans.map((p) => (p.id === plan.id ? { ...p, remaining, nextRun: due } : p)), orders: [...orders.reverse(), ...this.saved.orders] });
    }
    for (const l of this.saved.limits) if (l.state === 'waiting' && (l.checked?.at ?? l.createdAt) + KEEPER_DELAY <= now) this.compare(l.id);
    for (const id of new Set(this.saved.orders.filter((o) => o.state === 'waiting').map((o) => o.batchId))) {
      const { closesAt } = this.batch(id);
      if (closesAt + KEEPER_DELAY <= now) this.settle(id, closesAt);
    }
  }
  async getBatch(symbol: string, side: Side, id?: string) {
    this.catchUp();
    return this.batch(id ?? `${symbol}|${side}|${this.startOf(symbol, side, Date.now())}`);
  }
  async decryptOrders() { this.catchUp(); return this.saved.orders; }
  async placeOrder({ symbol, side, amount, batchId }: { symbol: string; side: Side; amount: Amount; batchId: string }, onStep: (s: OrderStep) => void) {
    onStep('encrypting'); await wait(900);
    maybeFail('order', 'Your order did not go through, and your balance has not changed. You can try again now.');
    onStep('joining'); await wait(900);
    const now = Date.now();
    if (batchId !== `${symbol}|${side}|${this.startOf(symbol, side, now)}`) throw new DataError('That batch closed while your order was being prepared, so nothing was sent. Look at the new batch, then try again.');
    const have = side === 'buy' ? this.saved.cash : this.saved.holdings.find((h) => h.symbol === symbol)?.units ?? 0n;
    if (amount > have) throw new DataError('That is more than you have now, so nothing was sent.');
    const order: Order = { id: hex(8), batchId, symbol, side, amount, placedAt: now, state: 'waiting' };
    this.save({ orders: [order, ...this.saved.orders], ...(side === 'buy' ? { cash: have - amount } : { holdings: this.addUnits(symbol, -amount) }) });
    return order;
  }
  async settleBatch(id: string, onStep: (s: SettleStep) => void) {
    const before = this.batch(id);
    if (before.state === 'open' && before.investors < this.rules.minInvestors && Date.now() < before.closesAt) throw new DataError('This batch needs three investors or the end of its window before it can settle.');
    onStep('closing'); await wait(900);
    maybeFail('settle', 'The batch did not settle this time. Your order is safe inside it, and you can try again now.');
    onStep('decrypting'); await wait(1300);
    onStep('swapping'); await wait(900);
    if (this.batch(id).state === 'settled') return; // The keeper got there first.
    const now = Date.now();
    this.settle(id, now);
    if (now < before.closesAt) this.save({ starts: { ...this.saved.starts, [`${before.symbol}|${before.side}`]: now } });
  }
  async claimOrder(id: string) {
    await wait(900);
    maybeFail('claim', 'The claim did not go through, and what you are owed is still waiting for you.');
    const order = this.saved.orders.find((o) => o.id === id)!;
    if (order.state !== 'ready') return order;
    const { symbol, side, amount, price, planId } = order, fill = order.fill!;
    const claimed: Order = { ...order, state: 'claimed' };
    const event = side === 'buy'
      ? this.log({ id, kind: planId ? 'plan-buy' : 'buy', symbol, price, units: fill, ...(planId ? { budget: -amount } : { cash: -amount }) })
      : this.log({ id, kind: 'sell', symbol, price, units: -amount, cash: fill });
    this.save({
      orders: this.saved.orders.map((o) => (o.id === id ? claimed : o)), activity: [event, ...this.saved.activity],
      ...(side === 'buy' ? { holdings: this.addUnits(symbol, fill) } : { cash: this.saved.cash + fill }),
    });
    return claimed;
  }
  async decryptActivity() { return [...this.saved.activity].sort((a, b) => b.date - a.date); }

  /* ---------- Plans ---------- */
  private async change(failure = 'The change did not go through, and your plan is as it was. You can try again now.') { await wait(900); maybeFail('plan', failure); }
  async decryptPlans() { this.catchUp(); return this.saved.plans; }
  async createPlan({ symbol, every, amount, budget }: NewPlan) {
    await this.change('The plan was not created, and your cash has not moved. You can try again now.');
    if (budget > this.saved.cash) throw new DataError('That budget is more than the cash you have now.');
    this.save({
      cash: this.saved.cash - budget,
      plans: [{ id: hex(8), symbol, every, amount, remaining: budget, nextRun: Date.now(), paused: false }, ...this.saved.plans],
      activity: [this.log({ kind: 'plan-fund', symbol, cash: -budget, budget }), ...this.saved.activity],
    });
    this.catchUp();
  }
  async setPlanPaused(id: string, paused: boolean) {
    await this.change();
    this.save({ plans: this.saved.plans.map((p) => (p.id === id ? { ...p, paused, nextRun: paused ? p.nextRun : Math.max(p.nextRun, Date.now()) } : p)) });
    this.catchUp();
  }
  async topUpPlan(id: string, amount: Amount) {
    await this.change();
    if (amount > this.saved.cash) throw new DataError('That is more than the cash you have now.');
    const { symbol } = this.saved.plans.find((p) => p.id === id)!;
    this.save({
      cash: this.saved.cash - amount, plans: this.saved.plans.map((p) => (p.id === id ? { ...p, remaining: p.remaining + amount } : p)),
      activity: [this.log({ kind: 'plan-fund', symbol, cash: -amount, budget: amount }), ...this.saved.activity],
    });
  }
  async endPlan(id: string) {
    await this.change();
    const { symbol, remaining } = this.saved.plans.find((p) => p.id === id)!;
    this.save({
      cash: this.saved.cash + remaining, plans: this.saved.plans.filter((p) => p.id !== id),
      activity: remaining ? [this.log({ kind: 'plan-return', symbol, cash: remaining, budget: -remaining }), ...this.saved.activity] : this.saved.activity,
    });
    return remaining;
  }

  /* ---------- Limit orders ---------- */
  /** What the contract does when it checks an order. */
  private compare(id: string): LimitCheck {
    const now = Date.now(), limit = this.saved.limits.find((l) => l.id === id)!, { symbol, side, amount } = limit;
    const update = (change: Partial<LimitOrder>) => this.save({ limits: this.saved.limits.map((l) => (l.id === id ? { ...l, ...change } : l)) });
    if (limit.expiry <= now) { update({ state: 'expired' }); return 'waiting'; }
    const price = priceOn(symbol, now), have = side === 'buy' ? this.saved.cash : this.saved.holdings.find((h) => h.symbol === symbol)?.units ?? 0n;
    update({ checked: { at: now, price } });
    if (!reached(side, limit.limit, price)) return 'waiting';
    if (amount > have) return 'short';
    const order: Order = { id: hex(8), batchId: `${symbol}|${side}|${this.startOf(symbol, side, now)}`, symbol, side, amount, placedAt: now, state: 'waiting' };
    update({ state: 'placed' });
    this.save({ orders: [order, ...this.saved.orders], ...(side === 'buy' ? { cash: have - amount } : { holdings: this.addUnits(symbol, -amount) }) });
    return 'placed';
  }
  async decryptLimits() { this.catchUp(); return this.saved.limits; }
  async createLimit({ days, ...order }: NewLimit, onStep: (step: LimitStep) => void) {
    onStep('encrypting'); await wait(900);
    maybeFail('limit', 'Your limit order was not created, and your balance has not changed. You can try again now.');
    onStep('allowing'); await wait(700);
    onStep('saving'); await wait(700);
    const now = Date.now();
    this.save({ limits: [{ ...order, id: hex(8), state: 'waiting', createdAt: now, expiry: now + days * DAY, checked: null }, ...this.saved.limits] });
  }
  async checkLimit(id: string) {
    await wait(900);
    maybeFail('limit', 'The check did not go through, and your order is still waiting. You can try again now.');
    return this.saved.limits.find((l) => l.id === id)?.state === 'waiting' ? this.compare(id) : 'placed';
  }
  async endLimit(id: string) {
    await wait(700);
    maybeFail('limit', 'The change did not go through, and your order is as it was. You can try again now.');
    this.save({ limits: this.saved.limits.filter((l) => l.id !== id) });
  }

  /* ---------- Dividends ---------- */
  async getDividends() { return [...this.saved.dividends].sort((a, b) => b.date - a.date); }
  async claimDividends() {
    await wait(900);
    maybeFail('claim', 'The claim did not go through, and your dividend is still waiting for you.');
    const { due } = this.saved, owed = due.reduce((sum, d) => sum + d.owed, 0n);
    this.save({ cash: this.saved.cash + owed, due: [], activity: [...due.map((d) => this.log({ kind: 'dividend', symbol: d.symbol, cash: d.owed })), ...this.saved.activity] });
    return owed;
  }

  /* ---------- Sharing ---------- */
  async getAccountant() { return this.saved.accountant; }
  async shareWith(address: string) {
    if (!isAddress(address)) throw new DataError('That is not a complete address. It starts with 0x and has 42 characters.');
    if (address.toLowerCase() === this.saved.session?.address.toLowerCase()) throw new DataError('That is your own address. Enter the one your accountant gave you.');
    await wait(900);
    maybeFail('share', 'The change did not go through, so nobody new can read your balances. You can try again now.');
    this.save({ accountant: { address, since: Date.now() } });
  }
  async stopSharing() {
    await wait(900);
    maybeFail('share', 'The change did not go through, so your accountant still has access. You can try again now.');
    this.save({ accountant: null });
  }
  async getClients() { return this.saved.clients; }
  async decryptClient(address: string) {
    await wait(700);
    const client = this.saved.clients.some((c) => c.address === address) && exampleClients.find((c) => c.address === address);
    if (!client) throw new DataError('This person is not sharing with you, so there is nothing you can read.');
    return client.books;
  }

  /* ---------- The public view ---------- */
  async getPublicRecord(): Promise<PublicRecord> {
    const { session, cash, holdings, orders, activity, accountant, plans, limits } = this.saved;
    const handle = (what: string) => handleFor(`${session?.address}|${what}`);
    const events: PublicRecord['events'] = [];
    const add = (id: string, date: number, what: string, hidden = true) => events.push({ id: `${id}${what}`, date, what, handle: hidden ? handle(id + what) : undefined });
    for (const a of activity) {
      const placed = orders.find((o) => o.id === a.id)?.placedAt ?? a.date - 5 * 60_000;
      const by = a.kind === 'plan-buy' ? 'A plan joined' : 'Joined';
      // Money is still an ordinary public token at the moment it is wrapped, so this one amount is visible.
      if (a.kind === 'deposit') add(a.id, a.date, `Wrapped ${formatUsd(a.cash)} into cUSD`, false);
      else if (a.kind === 'dividend') add(a.id, a.date, `Claimed a dividend from ${tokenName(a.symbol)}`);
      else if (a.kind === 'plan-fund') add(a.id, a.date, `Put money into a plan for ${tokenName(a.symbol)}`);
      else if (a.kind === 'plan-return') add(a.id, a.date, `Took money out of a plan for ${tokenName(a.symbol)}`);
      else { add(a.id, placed, `${by} a ${a.kind === 'sell' ? 'sell' : 'buy'} batch for ${tokenName(a.symbol)}`); add(a.id, a.date, `Claimed from a ${a.kind === 'sell' ? 'sell' : 'buy'} batch for ${tokenName(a.symbol)}`); }
    }
    for (const o of orders) if (o.state !== 'claimed') add(o.id, o.placedAt, `${o.planId ? 'A plan joined' : 'Joined'} a ${o.side} batch for ${tokenName(o.symbol)}`);
    for (const p of plans) add(p.id, p.nextRun, `A plan for ${tokenName(p.symbol)} ${p.paused ? 'is paused' : `runs next, and then ${EVERY_NAME[p.every]}`}`, false);
    for (const l of limits) add(l.id, l.createdAt, `Created a limit order to ${l.side} ${tokenName(l.symbol)}`);
    if (accountant) add('accountant', accountant.since, `Named ${accountant.address} as an observer`, false);
    return {
      balances: [{ symbol: 'cUSD', units: cash }, ...holdings, { symbol: 'Set aside', units: BigInt(orders.length + activity.length) }].map(({ symbol, units }) => ({ symbol, handle: handle(`${symbol}|${units}`) })),
      events: events.sort((a, b) => b.date - a.date),
    };
  }

  /* ---------- Examples ---------- */
  async loadExample() {
    const e = buildExample(Date.now(), this.rules.spread);
    this.save({
      cash: this.saved.cash + e.cash, holdings: e.holdings, due: e.due, dividends: [...this.saved.dividends, ...e.dividends],
      plans: [...this.saved.plans, e.plan], activity: [...this.saved.activity, ...e.activity],
    });
  }
  async loadExampleClients() { this.save({ clients: exampleClients.map(({ address, days }) => ({ address, since: Date.now() - days * DAY })) }); }
  async announceTestDividend() {
    const now = Date.now();
    const paying = this.saved.holdings.flatMap((h) => { const rate = assets.find((a) => a.symbol === h.symbol)?.dividend; return rate ? [{ symbol: h.symbol, units: h.units, rate: toAmount(rate) }] : []; });
    if (!paying.length) throw new DataError('Only NVIDIA and Apple pay a dividend here, so buy one of them first.');
    const due = new Map(this.saved.due.map((d) => [d.symbol, d.owed]));
    for (const p of paying) due.set(p.symbol, (due.get(p.symbol) ?? 0n) + worth(p.units, p.rate));
    this.save({ due: [...due].map(([symbol, owed]) => ({ symbol, owed })), dividends: [...paying.map(({ symbol, rate }) => ({ symbol, rate, date: now })), ...this.saved.dividends] });
  }
}

export const createPreview = (): BourseData => new PreviewData();
