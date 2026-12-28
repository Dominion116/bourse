import { encodeAbiParameters, getAddress, isAddress, zeroAddress, type Abi, type Address, type Hex } from 'viem';
import { abis } from '../../../onchain/abi.ts';
import { reasonOf, send, type Chain, type Fhe, type Wallet } from '../../../onchain/lib/chain.ts';
import { WINDOW, type Addresses, type Market } from '../../../onchain/lib/deployment.ts';
import { settleBatch } from '../../../onchain/lib/keeper.ts';
import { formatUsd, reached, toAmount, tokenName } from '../amount';
import { worthByDay } from '../ledger';
import { DAY, isoDay } from '../prices';
import {
  DataError, type Account, type Activity, type Amount, type Batch, type BourseData, type Client, type ClientBooks, type Dividend, type Every, type FundingStep, type HistoryPoint, type Holding,
  type Identity, type LimitCheck, type LimitOrder, type LimitStep, type NewLimit, type NewPlan, type Order, type OrderStep, type Plan, type Portfolio, type PublicRecord, type Quote, type Session, type SettleStep, type Side,
} from '../types';
import { KINDS, STATES, derive, type BatchFacts, type Entry } from './derive';
import { explain } from './errors';

/* ---------- What it needs from outside ---------- */
export type Pair = { handle: Hex; contract: Address };
/** Encryption and decryption. The browser does it in a worker, and the tests use the mock. */
export type Secrets = Pick<Fhe, 'encrypt' | 'decryptPublic'> & {
  /** Decrypts amounts that `user` may read. It only needs the wallet when there is no permit yet. */
  decrypt(pairs: Pair[], user: Address, wallet: () => Promise<Wallet>): Promise<Amount[]>;
  /** Which amounts `user` may read. */
  readable(pairs: Pair[], user: Address): Promise<boolean[]>;
  /** Downloads and starts what encryption needs. It is safe to call again. */
  prepare(): void;
  forget(): void;
};
export type Signer = { session: Session; wallet(): Promise<Wallet> };
export type Wallets = {
  readonly email: boolean;
  sendCode(email: string): Promise<void>;
  confirmCode(email: string, code: string): Promise<Signer>;
  connect(): Promise<Signer>;
  /** The test user of this browser, which is made on the first visit. */
  test(): Promise<Signer>;
  /** Finds the wallet of an earlier visit, or null if it is gone. */
  resume(session: Session): Promise<Signer | null>;
  signOut(): Promise<void>;
  /** Runs when the wallet switches to another account. */
  onLeave(run: () => void): void;
};
export type Server = {
  attest(identity: { address: Address; country: string; birthDate: string }): Promise<{ expiry: string; signature: Hex }>;
  /** Sends a little tBNB. `sent` is false if the address has enough. */
  gas(address: Address): Promise<{ sent: boolean }>;
  /** Daily prices of the real tokens, oldest first, as [time, dollars]. */
  history(): Promise<Record<string, [number, number][]>>;
};
export type Storage = { read(): string | null; write(text: string): void };
export type Options = { chain: Chain; addresses: Addresses; secrets: Secrets; wallets: Wallets; server: Server; storage: Storage; scan?: string; now?: () => number; wait?: (ms: number) => Promise<unknown> };

type Saved = { session: Session | null; verifiedUntil: number; onboarded: boolean };
type Books = { portfolio: Omit<Portfolio, 'history'>; orders: Order[]; plans: Plan[]; limits: LimitOrder[]; limitEvents: { id: string; date: number; what: string; handle: Hex }[]; activity: Activity[]; accountant: Client | null; handles: { symbol: string; handle: Hex }[]; entries: RawEntry[] };
type RawEntry = Omit<Entry, 'amount'> & { amount: Hex };
type AppMarket = Market & { app: string };

/** The contract allows 30 days. A few minutes less leaves room for a clock that is slightly wrong. */
const LONGEST = 30 * 86_400 - 600;
const EVERY: Every[] = ['week', 'fortnight', 'month'];
const EVERY_NAME: Record<Every, string> = { week: 'every 7 days', fortnight: 'every 14 days', month: 'every 30 days' };
const SCALE = 10n ** 12n;
/** Below this, an account asks for tBNB before it sends anything. Every step costs less. */
const LOW_GAS = 500_000_000_000_000n;
/** Several screens ask for the same things at once, so one reading serves all of them. */
const FRESH = 3_000;
const HISTORY_FRESH = 10 * 60_000;
/** How long before an identity check runs out the app starts to say so. */
const REMIND = 30 * DAY;
/** The app and the contracts name the fund differently. */
const appSymbol = (symbol: string) => (symbol === 'TBILL' ? 'T-bill fund' : symbol);
const millis = (seconds: bigint | number) => Number(seconds) * 1000;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const none = (handle: Hex) => BigInt(handle) === 0n;

/** Bourse on BNB Chain. Everything it shows comes from the contracts, so a new device sees the same account. */
export class ChainData implements BourseData {
  readonly preview = false;
  readonly fundingLimit = toAmount(1000);
  readonly rules = { minInvestors: 3, windowMs: WINDOW * 1000, spread: 0.001 };
  readonly pollEvery = 4000;
  readonly emailSignIn: boolean;

  private saved: Saved;
  private snapshot: Account;
  private listeners = new Set<() => void>();
  private signer: Signer | null = null;
  private books: { at: number; value: Promise<Books> } | null = null;
  private past: { at: number; value: ReturnType<Server['history']> } | null = null;
  private readonly markets: AppMarket[];
  private readonly now: () => number;
  private readonly wait: (ms: number) => Promise<unknown>;

  constructor(private readonly o: Options) {
    this.now = o.now ?? Date.now;
    this.wait = o.wait ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.markets = o.addresses.markets.map((m) => ({ ...m, app: appSymbol(m.symbol) }));
    this.emailSignIn = o.wallets.email;
    this.saved = this.restore();
    this.snapshot = this.look();
    o.wallets.onLeave(() => void this.signOut());
    // The check may have been renewed, withdrawn or run out since the last visit.
    if (this.saved.session) this.checkIdentity().then((verifiedUntil) => this.save({ verifiedUntil }), () => { /* The last known answer stands until the next visit. */ });
  }

  /* ---------- The session ---------- */
  private restore(): Saved {
    const blank: Saved = { session: null, verifiedUntil: 0, onboarded: false };
    try { return { ...blank, ...JSON.parse(this.o.storage.read() ?? '{}') }; } catch { return blank; }
  }
  private look(): Account {
    const { session, verifiedUntil, onboarded } = this.saved, left = verifiedUntil - this.now();
    return { session, verified: left > 0, onboarded, ...(left > 0 && left < REMIND && { runsOut: verifiedUntil }) };
  }
  private save(change: Partial<Saved>) {
    this.saved = { ...this.saved, ...change };
    this.o.storage.write(JSON.stringify(this.saved));
    const next = this.look(), now = this.snapshot;
    if (next.session === now.session && next.verified === now.verified && next.onboarded === now.onboarded && next.runsOut === now.runsOut) return;
    this.snapshot = next;
    this.listeners.forEach((l) => l());
  }
  getAccount = () => this.snapshot;
  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };

  private get me(): Address {
    if (!this.saved.session) throw new DataError('You are signed out. Sign in again to go on.');
    return this.saved.session.address as Address;
  }
  private wallet = async (): Promise<Wallet> => {
    this.signer ??= await this.o.wallets.resume(this.saved.session!);
    if (!this.signer) { await this.signOut(); throw new DataError('Your wallet is no longer connected, so please sign in again.'); }
    return this.signer.wallet();
  };
  private async checkIdentity(account = this.me) {
    const { registry } = this.o.addresses, args = [account] as const;
    const [valid, until] = await Promise.all([
      this.client.readContract({ address: registry, abi: abis.IdentityRegistry, functionName: 'isVerified', args }),
      this.client.readContract({ address: registry, abi: abis.IdentityRegistry, functionName: 'verifiedUntil', args }),
    ]);
    return valid ? millis(until) : 0;
  }
  private async enter(signer: Signer) {
    this.signer = signer;
    this.forget();
    const session = { ...signer.session, address: getAddress(signer.session.address) };
    const [verifiedUntil, balance] = await Promise.all([this.checkIdentity(session.address), this.client.readContract({ address: this.o.addresses.cash, abi: abis.ConfidentialUSD, functionName: 'confidentialBalanceOf', args: [session.address] })]);
    // Somebody who already has cash has opened this account before, perhaps on another device.
    this.save({ session, verifiedUntil, onboarded: !none(balance) });
  }
  private forget() { this.books = null; this.o.secrets.forget(); }

  sendCode(email: string) { return this.guard('We could not send the code. Check your connection, then try again.', () => this.o.wallets.sendCode(email)); }
  confirmCode(email: string, code: string) { return this.guard('We could not sign you in with that code. Check the six digits, or ask for a new code.', async () => this.enter(await this.o.wallets.confirmCode(email, code))); }
  connectWallet() { return this.guard('Your wallet did not connect. Open it, then try again.', async () => this.enter(await this.o.wallets.connect())); }
  useTestUser() { return this.guard('We could not open a test account. Check your connection, then try again.', async () => this.enter(await this.o.wallets.test())); }
  async signOut() {
    this.signer = null;
    this.forget();
    this.save({ session: null, verifiedUntil: 0, onboarded: false });
    await this.o.wallets.signOut().catch(() => { /* This browser has already forgotten the account. */ });
  }

  /* ---------- Reading and writing ---------- */
  private get client() { return this.o.chain.client; }
  private async guard<T>(fallback: string, work: () => Promise<T>): Promise<T> { try { return await work(); } catch (error) { throw explain(error, fallback); } }

  /** Makes sure there is tBNB for the network fee, and asks the website for some if there is not. */
  private async fuel() {
    const balance = () => this.client.getBalance({ address: this.me });
    const before = await balance();
    if (before >= LOW_GAS) return;
    try { if (!(await this.o.server.gas(this.me)).sent) return; } catch (error) { if (before > 0n) return; throw error; }
    for (let i = 0; i < 20; i++) { if ((await balance()) > before) return; await this.wait(1500); }
    throw new DataError('The tBNB for network fees is taking longer than usual. Try again in a minute.');
  }
  private async write(call: { address: Address; abi: Abi; functionName: string; args: readonly unknown[] }, onSent?: () => void) {
    await this.fuel();
    try { await send(this.o.chain, await this.wallet(), call as never, onSent); } finally { this.books = null; }
  }
  prepare() { this.o.secrets.prepare(); }
  private encrypt(values: Amount[], contract: Address) { return this.o.secrets.encrypt(values, contract, this.me); }
  /** Reads again until the public node has seen what was just sent. After a while it settles for what it has. */
  private async until<T>(read: () => Promise<T>, ready: (value: T) => boolean): Promise<T> {
    for (let i = 0; ; i++) { const value = await read(); if (ready(value) || i === 8) return value; this.books = null; await this.wait(1000); }
  }

  private market(symbol: string) { const m = this.markets.find((x) => x.app === symbol); if (!m) throw new DataError('Bourse does not trade that.'); return m; }
  private batcher(id: string) { const [symbol, side, n] = id.split('|') as [string, Side, string]; return { symbol, side, n: BigInt(n), address: this.market(symbol)[side] }; }
  private atBatcher(address: string) { for (const m of this.markets) for (const side of ['buy', 'sell'] as const) if (same(m[side], address)) return { symbol: m.app, side }; throw new Error(`${address} is not a batcher.`); }

  private read(): Promise<Books> {
    if (this.books && this.now() - this.books.at < FRESH) return this.books.value;
    const value = this.readBooks();
    const mine = (this.books = { at: this.now(), value });
    value.catch(() => { if (this.books === mine) this.books = null; });
    return value;
  }

  /** Balances and unclaimed dividends of an account, still encrypted. */
  private async tokensOf(account: Address) {
    const { cash } = this.o.addresses, args = [account] as const, { client } = this;
    const [balance, watcher, held] = await Promise.all([
      client.readContract({ address: cash, abi: abis.ConfidentialUSD, functionName: 'confidentialBalanceOf', args }),
      client.readContract({ address: cash, abi: abis.ConfidentialUSD, functionName: 'observer', args }),
      Promise.all(this.markets.map(async (m) => {
        const at = { address: m.asset, abi: abis.BourseAsset } as const;
        const [balance, watcher, owed, total, settled] = await Promise.all([
          client.readContract({ ...at, functionName: 'confidentialBalanceOf', args }), client.readContract({ ...at, functionName: 'observer', args }),
          client.readContract({ ...at, functionName: 'owedTo', args }), client.readContract({ ...at, functionName: 'accumulated' }), client.readContract({ ...at, functionName: 'settledAt', args }),
        ]);
        return { market: m, balance, watcher, owed, since: total - settled };
      })),
    ]);
    return { cash: { balance, watcher }, held };
  }
  private async historyOf(account: Address): Promise<RawEntry[]> {
    const all = await this.client.readContract({ address: this.o.addresses.history, abi: abis.AccountHistory, functionName: 'entriesOf', args: [account] });
    return all.map((e) => ({ kind: KINDS[e.kind], source: e.source, ref: BigInt(e.ref), at: millis(e.at), amount: e.amount }));
  }

  private async readBooks(): Promise<Books> {
    const { me, client } = this, { cash, vault, limits, history } = this.o.addresses;
    const [tokens, entries, planIds, limitIds, sharedSince] = await Promise.all([
      this.tokensOf(me), this.historyOf(me),
      client.readContract({ address: vault, abi: abis.PlanVault, functionName: 'plansOf', args: [me] }),
      client.readContract({ address: limits, abi: abis.LimitOrders, functionName: 'ordersOf', args: [me] }),
      client.readContract({ address: history, abi: abis.AccountHistory, functionName: 'sharedSince', args: [me] }),
    ]);
    const joined = [...new Map(entries.filter((e) => e.kind === 'join' || e.kind === 'plan-join').map((e) => [`${e.source}|${e.ref}`, e])).values()];
    const [rawPlans, rawLimits, batches] = await Promise.all([
      Promise.all(planIds.map(async (id) => ({ id, ...(await client.readContract({ address: vault, abi: abis.PlanVault, functionName: 'getPlan', args: [id] })) }))),
      Promise.all(limitIds.map(async (id) => { const order = await client.readContract({ address: limits, abi: abis.LimitOrders, functionName: 'getOrder', args: [id] }); return { id: String(id), ...order, ...this.atBatcher(order.batcher) }; })),
      Promise.all(joined.map(async ({ source, ref }) => {
        const at = { address: source as Address, abi: abis.BuyBatcher } as const, { symbol, side } = this.atBatcher(source);
        const [state, rate] = await Promise.all([client.readContract({ ...at, functionName: 'batchState', args: [ref] }), client.readContract({ ...at, functionName: 'exchangeRate', args: [ref] })]);
        return [`${source}|${ref}`, { id: `${symbol}|${side}|${ref}`, symbol, side, state: STATES[state], rate } satisfies BatchFacts] as const;
      })),
    ]);

    /* Everything is decrypted in one go, because each request to Zama's network takes seconds. */
    const pairs: Pair[] = [];
    const ask = (handle: Hex, contract: Address) => pairs.push({ handle, contract }) - 1;
    const cashAt = ask(tokens.cash.balance, cash);
    const heldAt = tokens.held.map((h) => [ask(h.balance, h.market.asset), ask(h.owed, h.market.asset)] as const);
    const plans = rawPlans.filter((p) => !p.ended).map((p) => ({ ...p, at: [ask(p.amount, vault), ask(p.remaining, vault)] as const }));
    const waits = rawLimits.filter((l) => !l.ended).map((l) => ({ ...l, at: [ask(l.limit, limits), ask(l.amount, limits), ask(l.remaining, limits)] as const }));
    const entriesAt = entries.map((e) => (e.kind === 'deposit' ? null : ask(e.amount, history)));
    const clear = await this.o.secrets.decrypt(pairs, me, this.wallet);

    const planSymbol = (id: bigint) => this.atBatcher(rawPlans.find((p) => p.id === id)!.batcher).symbol;
    const facts = new Map(batches);
    const { orders, activity } = derive(entries.map((e, i) => ({ ...e, amount: entriesAt[i] === null ? BigInt(e.amount) : clear[entriesAt[i]!] })), {
      batch: (source, ref) => facts.get(`${source}|${ref}`)!, planSymbol, assetSymbol: (a) => this.markets.find((m) => same(m.asset, a))!.app,
    });
    const held = tokens.held.map((h, i) => { const units = clear[heldAt[i][0]]; return { symbol: h.market.app, units, owed: clear[heldAt[i][1]] + (units * h.since) / SCALE }; });
    const bySymbol = held.filter((h) => h.owed).map(({ symbol, owed }) => ({ symbol, owed }));
    const watchers = [tokens.cash.watcher, ...tokens.held.map((h) => h.watcher)], accountant = watchers.find((w) => w !== zeroAddress);
    const waiting = entries.findLast((e) => e.kind === 'join' && orders.some((o) => o.state !== 'claimed' && o.batchId === facts.get(`${e.source}|${e.ref}`)!.id));
    return {
      portfolio: {
        cash: clear[cashAt], holdings: held.filter((h) => h.units).map(({ symbol, units }) => ({ symbol, units })),
        dividends: { owed: bySymbol.reduce((sum, d) => sum + d.owed, 0n), received: activity.reduce((sum, a) => (a.kind === 'dividend' ? sum + a.cash : sum), 0n), bySymbol },
      },
      orders, activity, entries,
      plans: plans.map((p) => ({ id: String(p.id), symbol: planSymbol(p.id), every: EVERY[p.every], amount: clear[p.at[0]], remaining: clear[p.at[1]], nextRun: millis(p.nextRun), paused: p.paused })).reverse(),
      limits: waits.map(({ id, symbol, side, at, createdAt, expiry, checkedAt, checkedPrice }): LimitOrder => ({
        id, symbol, side, limit: clear[at[0]], amount: clear[at[1]], createdAt: millis(createdAt), expiry: millis(expiry), checked: checkedAt ? { at: millis(checkedAt), price: checkedPrice } : null,
        state: !clear[at[2]] ? 'placed' : millis(expiry) <= this.now() ? 'expired' : 'waiting',
      })).reverse(),
      limitEvents: rawLimits.map((l) => ({ id: `limit-${l.id}`, date: millis(l.createdAt), what: `Created a limit order to ${l.side} ${tokenName(l.symbol)}`, handle: l.limit })),
      accountant: accountant ? { address: accountant, since: millis(sharedSince), ...(watchers.some((w) => !same(w, accountant)) && { partial: true }) } : null,
      handles: [{ symbol: 'cUSD', handle: tokens.cash.balance }, ...tokens.held.map((h) => ({ symbol: h.market.app, handle: h.balance })), { symbol: 'Set aside', handle: plans[0]?.remaining ?? waiting?.amount ?? '0x' }],
    };
  }

  /* ---------- Opening an account ---------- */
  /** The website signs a statement about the address, and the investor puts it onchain. The name stays in this browser. */
  verifyIdentity({ country, birthDate }: Identity) {
    return this.guard('We could not finish the check. Your details are still here, so you can try again.', async () => {
      const { expiry, signature } = await this.o.server.attest({ address: this.me, country, birthDate });
      await this.write({ address: this.o.addresses.registry, abi: abis.IdentityRegistry, functionName: 'submit', args: [this.me, BigInt(expiry), signature] });
      this.save({ verifiedUntil: millis(BigInt(expiry)) });
    });
  }
  addMoney(amount: Amount, onStep: (step: FundingStep) => void) {
    return this.guard('The test dollars did not arrive, and nothing was added. You can try again now.', async () => {
      if (amount > this.fundingLimit) throw new DataError('That is more than one request can add.');
      onStep('gas');
      const { usd, cash } = this.o.addresses;
      const [left] = await Promise.all([this.client.readContract({ address: usd, abi: abis.MockUSD, functionName: 'faucetRemaining', args: [this.me] }), this.fuel()]);
      if (amount > left) throw new DataError(left ? `You can add up to ${formatUsd(left)} more today.` : 'You have reached the limit of $10,000 in test dollars for today. You can add more tomorrow.');
      onStep('sending');
      const before = await this.client.readContract({ address: cash, abi: abis.ConfidentialUSD, functionName: 'confidentialBalanceOf', args: [this.me] });
      await this.write({ address: usd, abi: abis.MockUSD, functionName: 'faucetAndCall', args: [cash, amount, '0x'] }, () => onStep('encrypting'));
      await this.until(() => this.client.readContract({ address: cash, abi: abis.ConfidentialUSD, functionName: 'confidentialBalanceOf', args: [this.me] }), (after) => after !== before);
    });
  }
  async finishOnboarding() { this.save({ onboarded: true }); }

  /* ---------- Prices and balances ---------- */
  private latest(m: Market) { return this.client.readContract({ address: this.o.addresses.board, abi: abis.PriceBoard, functionName: 'latest', args: [m.stock] }); }
  private daily() {
    if (!this.past || this.now() - this.past.at > HISTORY_FRESH) {
      const mine = (this.past = { at: this.now(), value: this.o.server.history() });
      mine.value.catch(() => { if (this.past === mine) this.past = null; });
    }
    return this.past.value;
  }
  /** 90 daily prices that end with the price on the board. The fund has no market, so its price follows from its yield. */
  private async pricesOf(m: AppMarket): Promise<HistoryPoint[]> {
    const [price, , yieldBps] = await this.latest(m), today = this.now();
    if (yieldBps) return Array.from({ length: 90 }, (_, i) => { const ago = 89 - i; return { date: isoDay(today - ago * DAY), value: price - (price * BigInt(yieldBps) * BigInt(ago)) / 3_650_000n }; });
    const known = new Map(((await this.daily())[m.symbol] ?? []).map(([time, dollars]) => [isoDay(time), toAmount(dollars)]));
    const points: HistoryPoint[] = [];
    for (let ago = 89; ago > 0; ago--) { const date = isoDay(today - ago * DAY), value = known.get(date) ?? points.at(-1)?.value; if (value) points.push({ date, value }); }
    return [...points, { date: isoDay(today), value: price }];
  }
  getQuotes(): Promise<Record<string, Quote>> {
    return this.guard('We could not load the prices. You can try again now.', async () => Object.fromEntries(await Promise.all(this.markets.map(async (m) => {
      const [[price, updatedAt], points] = await Promise.all([this.latest(m), this.pricesOf(m).catch(() => [])]);
      const before = points.at(-2)?.value;
      return [m.app, { price, updatedAt: millis(updatedAt), change: before ? (Number(price) / Number(before) - 1) * 100 : null }] as const;
    }))));
  }
  getPriceHistory(symbol: string) {
    return this.guard('We could not load the past prices. You can try again now.', async () => {
      const points = await this.pricesOf(this.market(symbol));
      if (points.length < 2) throw new Error('No past prices.');
      return points;
    });
  }
  decryptPortfolio(): Promise<Portfolio> {
    return this.guard('We could not decrypt your balances. Your money has not moved, and you can try again now.', async () => {
      const books = await this.read(), { portfolio } = books;
      const history = await Promise.all(this.markets.map(async (m) => [m.app, await this.pricesOf(m)] as const)).then((all) => worthByDay({ ...books, ...portfolio }, Object.fromEntries(all)), () => []);
      return { ...portfolio, history };
    });
  }
  private part<K extends keyof Books>(key: K): Promise<Books[K]> { return this.guard('We could not decrypt your account. Your money has not moved, and you can try again now.', async () => (await this.read())[key]); }
  decryptOrders() { return this.part('orders'); }
  decryptActivity() { return this.part('activity'); }
  decryptPlans() { return this.part('plans'); }

  /* ---------- Batches and orders ---------- */
  getBatch(symbol: string, side: Side, id?: string): Promise<Batch> {
    return this.guard('We could not read the batch.', async () => {
      const at = { address: this.market(symbol)[side], abi: abis.BuyBatcher } as const, { client } = this;
      const n = id ? this.batcher(id).n : await client.readContract({ ...at, functionName: 'currentBatchId' });
      const [info, state, joined] = await Promise.all([
        client.readContract({ ...at, functionName: 'batchInfo', args: [n] }), client.readContract({ ...at, functionName: 'batchState', args: [n] }), client.readContract({ ...at, functionName: 'hasJoined', args: [n, this.me] }),
      ]);
      return { id: `${symbol}|${side}|${n}`, symbol, side, joined, investors: info.investors, closesAt: info.closesAt ? millis(info.closesAt) : null, state: STATES[state], total: info.total || undefined };
    });
  }
  placeOrder({ symbol, side, amount, batchId }: { symbol: string; side: Side; amount: Amount; batchId: string }, onStep: (step: OrderStep) => void): Promise<Order> {
    return this.guard('Your order did not go through, and your balance has not changed. You can try again now.', async () => {
      const m = this.market(symbol), token = side === 'buy' ? this.o.addresses.cash : m.asset, { n, address: batcher } = this.batcher(batchId);
      onStep('encrypting');
      const { portfolio, orders } = await this.read(), before = orders.find((x) => x.id === batchId)?.amount ?? 0n;
      const have = side === 'buy' ? portfolio.cash : portfolio.holdings.find((h) => h.symbol === symbol)?.units ?? 0n;
      // The contract can't refuse an order that is too large, because it can't see it. It would send nothing instead.
      if (amount > have) throw new DataError('That is more than you have now, so nothing was sent.');
      const { handles, proof } = await this.encrypt([amount], token);
      onStep('joining');
      await this.write({ address: token, abi: abis.ConfidentialUSD, functionName: 'confidentialTransferAndCall', args: [batcher, handles[0], proof, encodeAbiParameters([{ type: 'uint256' }], [n])] });
      const after = await this.until(() => this.read(), (b) => (b.orders.find((x) => x.id === batchId)?.amount ?? 0n) !== before);
      return after.orders.find((x) => x.id === batchId) ?? { id: batchId, batchId, symbol, side, amount, placedAt: this.now(), state: 'waiting' };
    });
  }
  settleBatch(batchId: string, onStep: (step: SettleStep) => void) {
    return this.guard('The batch did not settle this time. Your order is safe inside it, and you can try again now.', async () => {
      const { n, address } = this.batcher(batchId), at = { address, abi: abis.BuyBatcher } as const;
      const state = async () => STATES[await this.client.readContract({ ...at, functionName: 'batchState', args: [n] })];
      /** The keeper or another investor can do any of these steps first, which is just as good. */
      const orElse = async (work: Promise<unknown>, done: (s: string) => boolean) => { try { await work; } catch (error) { if (!done(await state())) throw error; } };
      if ((await state()) === 'open') { onStep('closing'); await orElse(this.write({ ...at, functionName: 'dispatchBatch', args: [] }), (s) => s !== 'open'); await this.until(state, (s) => s !== 'open'); }
      if ((await state()) === 'settling') {
        onStep('decrypting');
        await this.fuel();
        await orElse(settleBatch(this.o.chain, await this.wallet(), this.o.secrets, address, n, () => onStep('swapping')), (s) => s !== 'settling');
        await this.until(state, (s) => s !== 'settling');
      }
      this.books = null;
    });
  }
  claimOrder(orderId: string): Promise<Order> {
    return this.guard('The claim did not go through, and what you are owed is still waiting for you.', async () => {
      const find = (b: Books) => b.orders.find((x) => x.id === orderId);
      const order = find(await this.read());
      if (!order || order.state === 'claimed' || order.state === 'waiting') { if (order) return order; throw new DataError('There is nothing left to collect from this batch.'); }
      const { n, address } = this.batcher(order.batchId), at = { address, abi: abis.BuyBatcher } as const;
      await this.write((order.state === 'canceled' ? { ...at, functionName: 'quit', args: [n] } : { ...at, functionName: 'claim', args: [n, this.me] }));
      const after = find(await this.until(() => this.read(), (b) => { const x = find(b); return !x || x.state === 'claimed'; }));
      return after ?? { ...order, state: 'claimed' };
    });
  }

  /* ---------- Plans ---------- */
  private planWrite(functionName: string, args: unknown[]) { return this.write({ address: this.o.addresses.vault, abi: abis.PlanVault, functionName, args }); }
  /** Lets the vault take a budget from this account's cash, for one hour. */
  private async allowVault() {
    const { cash, vault } = this.o.addresses, at = { address: cash, abi: abis.ConfidentialUSD } as const;
    if (await this.client.readContract({ ...at, functionName: 'isOperator', args: [this.me, vault] })) return;
    await this.write({ ...at, functionName: 'setOperator', args: [vault, Math.floor(this.now() / 1000) + 3600] });
  }
  /** Places a plan's order now instead of waiting for the keeper. If it can't, the keeper does it within minutes. */
  private async runNow(id: bigint) { try { await this.planWrite('run', [id]); } catch (error) { console.warn(`Bourse: the plan waits for the keeper (${reasonOf(error)})`); } }

  createPlan({ symbol, every, amount, budget }: NewPlan) {
    return this.guard('The plan was not created, and your cash has not moved. You can try again now.', async () => {
      const { vault } = this.o.addresses, plansOf = () => this.client.readContract({ address: vault, abi: abis.PlanVault, functionName: 'plansOf', args: [this.me] });
      if (budget > (await this.read()).portfolio.cash) throw new DataError('That budget is more than the cash you have now.');
      const before = (await plansOf()).length;
      const { handles, proof } = await this.encrypt([amount, budget], vault);
      await this.allowVault();
      await this.planWrite('createPlan', [this.market(symbol).buy, EVERY.indexOf(every), handles[0], handles[1], proof]);
      const ids = await this.until(plansOf, (all) => all.length > before);
      if (ids.length > before) await this.runNow(ids.at(-1)!);
    });
  }
  setPlanPaused(planId: string, paused: boolean) {
    return this.guard('The change did not go through, and your plan is as it was. You can try again now.', async () => {
      await this.planWrite('setPaused', [BigInt(planId), paused]);
      const plan = (await this.until(() => this.read(), (b) => b.plans.find((p) => p.id === planId)?.paused === paused)).plans.find((p) => p.id === planId);
      if (plan && !plan.paused && plan.remaining && plan.nextRun <= this.now()) await this.runNow(BigInt(planId));
    });
  }
  topUpPlan(planId: string, amount: Amount) {
    return this.guard('The change did not go through, and your plan is as it was. You can try again now.', async () => {
      const { portfolio, plans } = await this.read(), before = plans.find((p) => p.id === planId)?.remaining;
      if (amount > portfolio.cash) throw new DataError('That is more than the cash you have now.');
      const { handles, proof } = await this.encrypt([amount], this.o.addresses.vault);
      await this.allowVault();
      await this.planWrite('topUp', [BigInt(planId), handles[0], proof]);
      await this.until(() => this.read(), (b) => b.plans.find((p) => p.id === planId)?.remaining !== before);
    });
  }
  endPlan(planId: string): Promise<Amount> {
    return this.guard('The change did not go through, and your plan is as it was. You can try again now.', async () => {
      const left = (await this.read()).plans.find((p) => p.id === planId)?.remaining ?? 0n;
      await this.planWrite('endPlan', [BigInt(planId)]);
      await this.until(() => this.read(), (b) => !b.plans.some((p) => p.id === planId));
      return left;
    });
  }

  /* ---------- Limit orders ---------- */
  decryptLimits() { return this.part('limits'); }
  private limitWrite(functionName: string, args: unknown[]) { return this.write({ address: this.o.addresses.limits, abi: abis.LimitOrders, functionName, args }); }
  createLimit({ symbol, side, limit, amount, days }: NewLimit, onStep: (step: LimitStep) => void) {
    return this.guard('Your limit order was not created, and your balance has not changed. You can try again now.', async () => {
      const { cash, limits } = this.o.addresses, m = this.market(symbol), token = side === 'buy' ? cash : m.asset;
      onStep('encrypting');
      const { limits: others } = await this.read();
      const { handles, proof } = await this.encrypt([limit, amount], limits);
      const expiry = Math.floor(this.now() / 1000) + Math.min(days * 86_400, LONGEST);

      // One permission serves every order that spends the same token, so it has to last as long as the longest of them.
      onStep('allowing');
      const last = Math.max(0, ...others.filter((o) => o.state === 'waiting' && o.side === side && (side === 'buy' || o.symbol === symbol)).map((o) => o.expiry / 1000));
      const at = { address: token, abi: abis.ConfidentialUSD } as const;
      const allowed = last >= expiry && (await this.client.readContract({ ...at, functionName: 'isOperator', args: [this.me, limits] }));
      if (!allowed) await this.write({ ...at, functionName: 'setOperator', args: [limits, Math.max(expiry, last)] });

      onStep('saving');
      await this.limitWrite('createOrder', [m[side], expiry, handles[0], handles[1], proof]);
      await this.until(() => this.read(), (b) => b.limits.length > others.length);
    });
  }
  checkLimit(id: string): Promise<LimitCheck> {
    return this.guard('The check did not go through, and your order is still waiting. You can try again now.', async () => {
      const find = (b: Books) => b.limits.find((l) => l.id === id), before = find(await this.read());
      if (!before || before.state !== 'waiting') return 'placed';
      await this.limitWrite('check', [BigInt(id)]);
      const after = find(await this.until(() => this.read(), (b) => find(b)?.checked?.at !== before.checked?.at));
      if (after?.state === 'placed') return 'placed';
      return after?.checked && reached(after.side, after.limit, after.checked.price) ? 'short' : 'waiting';
    });
  }
  endLimit(id: string) {
    return this.guard('The change did not go through, and your order is as it was. You can try again now.', async () => {
      await this.limitWrite('endOrder', [BigInt(id)]);
      await this.until(() => this.read(), (b) => !b.limits.some((l) => l.id === id));
    });
  }

  /* ---------- Dividends ---------- */
  getDividends(): Promise<Dividend[]> {
    return this.guard('We could not load the announcements. You can try again now.', async () => (await Promise.all(this.markets.map(async (m) =>
      (await this.client.readContract({ address: m.asset, abi: abis.BourseAsset, functionName: 'dividends' })).map((d) => ({ symbol: m.app, rate: d.dollarsPerShare, date: millis(d.date) }))))).flat().sort((a, b) => b.date - a.date));
  }
  claimDividends(): Promise<Amount> {
    return this.guard('The claim did not go through, and your dividend is still waiting for you.', async () => {
      const { bySymbol } = (await this.read()).portfolio.dividends;
      // Each asset pays its own dividends, so each one takes a transaction.
      for (const { symbol } of bySymbol) await this.write({ address: this.market(symbol).asset, abi: abis.BourseAsset, functionName: 'claimDividends', args: [] });
      await this.until(() => this.read(), (b) => !b.portfolio.dividends.owed);
      return bySymbol.reduce((sum, d) => sum + d.owed, 0n);
    });
  }
  announceTestDividend() {
    return this.guard('The dividend was not announced. You can try again now.', async () => {
      const { issuer } = this.o.addresses, { holdings } = (await this.read()).portfolio;
      const rates = await Promise.all(holdings.map(async (h) => ({ asset: this.market(h.symbol).asset, rate: await this.client.readContract({ address: issuer, abi: abis.TestIssuer, functionName: 'rateOf', args: [this.market(h.symbol).asset] }) })));
      const paying = rates.filter((r) => r.rate);
      if (!paying.length) throw new DataError('Only NVIDIA and Apple pay a dividend here, so buy one of them first.');
      await this.write({ address: issuer, abi: abis.TestIssuer, functionName: 'announce', args: [paying[0].asset] });
      await this.until(() => this.read(), (b) => b.portfolio.dividends.owed > 0n);
    });
  }

  /* ---------- Sharing ---------- */
  getAccountant() { return this.part('accountant'); }
  /** Cash and each of the four assets keep their own list of who may read them. */
  private async setObserver(to: Address, order: Address[]) {
    for (const address of order) {
      const at = { address, abi: abis.ConfidentialUSD } as const;
      if (!same(await this.client.readContract({ ...at, functionName: 'observer', args: [this.me] }), to)) await this.write({ ...at, functionName: 'setObserver', args: [this.me, to] });
    }
    await this.until(() => this.read(), ({ accountant: a }) => (to === zeroAddress ? !a : !!a && same(a.address, to) && !a.partial));
  }
  shareWith(address: string) {
    return this.guard('Sharing did not finish, so your accountant may only see part of your account. You can try again now.', async () => {
      if (!isAddress(address, { strict: false }) || same(address, zeroAddress)) throw new DataError('That is not a complete address. It starts with 0x and has 42 characters.');
      if (same(address, this.me)) throw new DataError('That is your own address. Enter the one your accountant gave you.');
      await this.setObserver(getAddress(address), [this.o.addresses.cash, ...this.markets.map((m) => m.asset)]);
    });
  }
  /** Cash goes last, so the person stays on the screen until they can read nothing new. */
  stopSharing() { return this.guard('The change did not finish, so your accountant may still have access. You can try again now.', () => this.setObserver(zeroAddress, [...this.markets.map((m) => m.asset), this.o.addresses.cash])); }

  getClients(): Promise<Client[]> {
    return this.guard('We could not load your clients. You can try again now.', async () => {
      const { history, cash } = this.o.addresses;
      const all = await this.client.readContract({ address: history, abi: abis.AccountHistory, functionName: 'sharesWith', args: [this.me] });
      const latest = [...new Map(all.map((s) => [s.client, millis(s.since)])).entries()];
      const still = await Promise.all(latest.map(([client]) => this.client.readContract({ address: cash, abi: abis.ConfidentialUSD, functionName: 'observer', args: [client] })));
      return latest.flatMap(([address, since], i) => (same(still[i], this.me) ? [{ address, since }] : [])).reverse();
    });
  }
  decryptClient(address: string): Promise<ClientBooks> {
    return this.guard('We could not decrypt this account. You can try again now.', async () => {
      const refuse = () => new DataError('This person is not sharing with you, so there is nothing you can read.');
      if (!isAddress(address, { strict: false })) throw refuse();
      const { cash, history } = this.o.addresses, account = getAddress(address), [tokens, entries] = await Promise.all([this.tokensOf(account), this.historyOf(account)]);
      const mine = (watcher: Address) => same(watcher, this.me);
      if (!mine(tokens.cash.watcher)) throw refuse();
      const held = tokens.held.filter((h) => mine(h.watcher));
      const paid = entries.filter((e) => e.kind === 'dividend').map((e) => ({ handle: e.amount, contract: history }));
      const open = paid.length ? await this.o.secrets.readable(paid, this.me) : [];
      const clear = await this.o.secrets.decrypt([{ handle: tokens.cash.balance, contract: cash }, ...held.flatMap((h) => [{ handle: h.balance, contract: h.market.asset }, { handle: h.owed, contract: h.market.asset }]), ...paid.filter((_, i) => open[i])], this.me, this.wallet);
      const books = held.map((h, i) => ({ symbol: h.market.app, units: clear[1 + i * 2], owed: clear[2 + i * 2] + (clear[1 + i * 2] * h.since) / SCALE }));
      return { cash: clear[0], holdings: books.filter((b) => b.units).map(({ symbol, units }): Holding => ({ symbol, units })), owed: books.reduce((s, b) => s + b.owed, 0n), received: clear.slice(1 + held.length * 2).reduce((s, x) => s + x, 0n) };
    });
  }

  /* ---------- The public view ---------- */
  getPublicRecord(): Promise<PublicRecord> {
    return this.guard('We could not load your public record. You can try again now.', async () => {
      const { entries, handles, plans, limitEvents, accountant } = await this.read();
      const planSymbol = new Map<bigint, string>();
      for (const id of new Set(entries.filter((e) => e.kind.startsWith('plan-') && e.kind !== 'plan-join').map((e) => e.ref))) planSymbol.set(id, this.atBatcher((await this.client.readContract({ address: this.o.addresses.vault, abi: abis.PlanVault, functionName: 'getPlan', args: [id] })).batcher).symbol);
      const say = (e: RawEntry) => {
        if (e.kind === 'deposit') return `Wrapped ${formatUsd(BigInt(e.amount))} into cUSD`;
        if (e.kind === 'dividend') return `Claimed a dividend from ${tokenName(this.markets.find((m) => same(m.asset, e.source))!.app)}`;
        if (e.kind === 'plan-fund') return `Put money into a plan for ${tokenName(planSymbol.get(e.ref))}`;
        if (e.kind === 'plan-return') return `Took money out of a plan for ${tokenName(planSymbol.get(e.ref))}`;
        const { symbol, side } = this.atBatcher(e.source), batch = `a ${side} batch for ${tokenName(symbol)}`;
        return e.kind === 'join' ? `Joined ${batch}` : e.kind === 'plan-join' ? `A plan joined ${batch}` : e.kind === 'claim' ? `Claimed from ${batch}` : `Took a deposit back from ${batch}`;
      };
      return {
        balances: handles, link: this.o.scan && `${this.o.scan}/address/${this.me}`,
        events: [
          ...entries.map((e, i) => ({ id: String(i), date: e.at, what: say(e), handle: e.kind === 'deposit' ? undefined : e.amount })),
          ...plans.map((p) => ({ id: `plan-${p.id}`, date: p.nextRun, what: `A plan for ${tokenName(p.symbol)} ${p.paused ? 'is paused' : `runs next, and then ${EVERY_NAME[p.every]}`}` })),
          ...limitEvents,
          ...(accountant ? [{ id: 'accountant', date: accountant.since, what: `Named ${accountant.address} as an observer` }] : []),
        ].sort((a, b) => b.date - a.date),
      };
    });
  }
}
