/** Runs the website's own data layer against the contracts. Only the browser's wallet, worker and server calls are replaced. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getAddress, type Address, type Hex } from 'viem';
import { abis } from '../abi.ts';
import { send, type Wallet } from '../lib/chain.ts';
import { deployBourse } from '../lib/deploy.ts';
import { keep } from '../lib/keeper.ts';
import { attest, giveGas } from '../lib/server.ts';
import { live, PRICES, quiet } from './live.ts';
import { DAY, USD, WINDOW } from './setup.js';

/* The website has its own compiler settings, so it is loaded without its types. */
type App = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const { ChainData } = await import(new URL('../../src/data/chain/data.ts', import.meta.url).href) as { ChainData: new (options: unknown) => App };
const { derive } = await import(new URL('../../src/data/chain/derive.ts', import.meta.url).href) as { derive: App };

type Pair = { handle: Hex; contract: Address };
const near = (got: bigint, fair: bigint) => assert.ok(fair - got >= -2n && fair - got <= 4n, `got ${got}, fair is ${fair}`);
const said = (message: RegExp) => (e: Error) => message.test(e.message) || assert.fail(`It said: ${e.message}`);

async function open() {
  const t = await live(), addresses = await deployBourse(t.options);
  let skew = 0, clock = Number((await t.client.getBlock()).timestamp) * 1000;
  /** Time only moves when a test says so, and then the app reads the chain again. */
  const tick = async () => { clock = Number((await t.client.getBlock()).timestamp) * 1000 + (skew += 4_000); };
  const later = async (seconds: number) => { await t.networkHelpers.time.increase(seconds); await tick(); };

  /** One browser. `signatures` counts how often its wallet had to sign a permit. */
  const visit = (wallet: Wallet, kept: { text: string | null } = { text: null }) => {
    let permit = false;
    const counts = { signatures: 0, gas: 0 }, signer = (session: { address: string }) => ({ session, wallet: async () => wallet });
    const app: App = new ChainData({
      chain: t.chain, addresses, now: () => clock, wait: async () => {}, storage: { read: () => kept.text, write: (text: string) => { kept.text = text; } },
      wallets: { email: false, test: async () => signer({ address: wallet.account.address.toLowerCase(), method: 'test' } as never), connect: async () => signer({ address: wallet.account.address.toLowerCase(), method: 'wallet' } as never), resume: async (session: never) => signer(session), signOut: async () => {}, onLeave: () => {} },
      secrets: {
        encrypt: t.fhe.encrypt, decryptPublic: t.fhe.decryptPublic, prepare: () => {}, forget: () => { permit = false; },
        async decrypt(pairs: Pair[], user: Address, ask: () => Promise<Wallet>) { if (!permit) { await ask(); permit = true; counts.signatures++; } assert.equal(user, getAddress(wallet.account.address)); const out = []; for (const p of pairs) out.push(await t.fhe.decrypt(p.handle, p.contract, wallet)); return out; },
        readable: (pairs: Pair[], user: Address) => Promise.all(pairs.map((p) => t.fhe.decrypt(p.handle, p.contract, { account: { address: user } } as Wallet).then(() => true, () => false))),
      },
      server: {
        async attest(input: unknown) { const { status, body } = await attest(input, { attester: t.attester, registry: addresses.registry, chainId: 31337, now: await t.now() }); if (status !== 200) throw new Error(String(body.error)); return body; },
        async gas(address: Address) { counts.gas++; const { status, body } = await giveGas({ address }, { chain: t.chain, operator: t.gas, drip: addresses.drip }); if (status !== 200) throw new Error(String(body.error)); return body; },
        history: async () => ({ NVDAon: [[clock - 2 * DAY * 1000, 120], [clock - DAY * 1000, 140]], AAPLon: [[clock - DAY * 1000, 350]], TSLAon: [[clock - DAY * 1000, 390]] }),
      },
    });
    return { app, kept, counts };
  };
  /** Opens an account the way a person would. */
  const join = async (dollars = 1_000n * USD, given?: Wallet) => {
    const wallet = given ?? await t.newWallet(), v = visit(wallet);
    await v.app.connectWallet();
    await v.app.verifyIdentity({ name: 'Made Up', country: 'NG', birthDate: '1990-01-01' });
    if (dollars) await v.app.addMoney(dollars, quiet);
    await v.app.finishOnboarding();
    await tick();
    return { ...v, wallet, address: getAddress(wallet.account.address) };
  };
  const order = async (app: App, symbol: string, side: string, amount: bigint) => { const o = await app.placeOrder({ symbol, side, amount, batchId: (await app.getBatch(symbol, side)).id }, quiet); await tick(); return o; };
  const keeper = async () => { const r = await keep({ chain: t.chain, keeper: t.keeper, fhe: t.fhe, addresses, prices: PRICES, log: quiet }); await tick(); return r; };
  return { ...t, keeper_: t.keeper, addresses, visit, join, order, keeper, tick, later };
}

void describe('The app on the contracts', () => {
  void it('takes a new person from sign-in to a claimed dividend', async () => {
    const t = await open(), wallet = await t.newWallet(), { app, counts, kept } = t.visit(wallet);
    assert.equal(await t.client.getBalance({ address: wallet.account.address }), 0n);
    assert.deepEqual(app.getAccount(), { session: null, verified: false, onboarded: false });

    await app.connectWallet();
    assert.deepEqual([app.getAccount().session.address, app.getAccount().verified], [getAddress(wallet.account.address), false]);
    await assert.rejects(app.verifyIdentity({ name: 'A Child', country: 'NG', birthDate: '2020-01-01' }), said(/could not finish the check/));
    await app.verifyIdentity({ name: 'Made Up', country: 'NG', birthDate: '1990-01-01' });
    assert.equal(app.getAccount().verified, true);
    const steps: string[] = [];
    await app.addMoney(500n * USD, (s: string) => steps.push(s));
    assert.deepEqual(steps, ['gas', 'sending', 'encrypting']);
    await app.finishOnboarding();
    await t.tick();
    assert.equal((await app.decryptPortfolio()).cash, 500n * USD);
    assert.equal(counts.gas, 1);

    // Two others trade as well, so the batch can settle at once.
    const [b, c] = [await t.join(), await t.join()];
    const empty = await app.getBatch('NVDAon', 'buy');
    assert.deepEqual([empty.id, empty.investors, empty.closesAt, empty.state, empty.joined], ['NVDAon|buy|1', 0, null, 'open', false]);
    await assert.rejects(app.placeOrder({ symbol: 'NVDAon', side: 'buy', amount: 501n * USD, batchId: empty.id }, quiet), said(/more than you have/));
    const placed = await t.order(app, 'NVDAon', 'buy', 200n * USD);
    assert.deepEqual([placed.state, placed.amount, placed.fill], ['waiting', 200n * USD, undefined]);
    await assert.rejects(app.settleBatch(placed.batchId, quiet), said(/needs three investors/));
    await t.order(b.app, 'NVDAon', 'buy', 90n * USD);
    await t.order(c.app, 'NVDAon', 'buy', 33_330_000n);
    const batch = await app.getBatch('NVDAon', 'buy', placed.batchId);
    assert.deepEqual([batch.investors, batch.joined, batch.total], [3, true, undefined]);
    const settling: string[] = [];
    await app.settleBatch(placed.batchId, (s: string) => settling.push(s));
    assert.deepEqual(settling, ['closing', 'decrypting', 'swapping']);
    await b.app.settleBatch(placed.batchId, quiet); // It is settled already, which is fine.
    await t.tick();
    const [ready] = await app.decryptOrders(), rate = (PRICES.NVDAon! * 10_010n) / 10_000n;
    assert.equal(ready.state, 'ready');
    // The batch keeps its rate to six decimals, so the price it implies can be off by a millionth.
    assert.ok(ready.price - rate < 150n && rate - ready.price < 150n);
    near(ready.fill, (200n * USD * USD) / rate);
    assert.equal((await app.getBatch('NVDAon', 'buy', placed.batchId)).total, 323_330_000n);
    const claimed = await app.claimOrder(ready.id);
    assert.deepEqual([claimed.state, claimed.fill], ['claimed', ready.fill]);
    await t.tick();
    const after = await app.decryptPortfolio();
    assert.deepEqual([after.cash, after.holdings], [300n * USD, [{ symbol: 'NVDAon', units: ready.fill }]]);

    await app.announceTestDividend();
    await t.tick();
    const { owed, bySymbol } = (await app.decryptPortfolio()).dividends;
    assert.equal(owed, (ready.fill * 250_000n) / USD);
    assert.deepEqual(bySymbol, [{ symbol: 'NVDAon', owed }]);
    assert.equal((await app.getDividends())[0].rate, 250_000n);
    assert.equal(await app.claimDividends(), owed);
    await t.tick();
    const done = await app.decryptPortfolio();
    assert.deepEqual([done.cash, done.dividends.owed, done.dividends.received], [300n * USD + owed, 0n, owed]);
    assert.deepEqual((await app.decryptActivity()).map((a: App) => [a.kind, a.symbol, a.cash, a.units]), [['dividend', 'NVDAon', owed, 0n], ['buy', 'NVDAon', -200n * USD, ready.fill], ['deposit', undefined, 500n * USD, 0n]]);
    assert.equal(counts.signatures, 1);
    assert.equal(counts.gas, 1);

    // The same account on a new device, and then in the same browser tomorrow.
    const other = t.visit(wallet);
    await other.app.connectWallet();
    assert.deepEqual([other.app.getAccount().verified, other.app.getAccount().onboarded], [true, true]);
    assert.equal((await other.app.decryptPortfolio()).cash, done.cash);
    assert.equal((await t.visit(wallet, kept).app.decryptPortfolio()).cash, done.cash);
    assert.doesNotMatch(kept.text!, /Made Up|1990/);
    await app.signOut();
    assert.deepEqual(app.getAccount(), { session: null, verified: false, onboarded: false });
  });

  void it('sells, and shows prices, history and the public record', async () => {
    const t = await open(), { app, address } = await t.join();
    await t.order(app, 'T-bill fund', 'buy', 103n * USD);
    await t.order(app, 'T-bill fund', 'buy', 100n * USD); // A second order joins the same one.
    assert.deepEqual((await app.decryptOrders()).map((o: App) => [o.id, o.amount]), [['T-bill fund|buy|1', 203n * USD]]);
    await t.later(WINDOW);
    await t.keeper();
    await app.claimOrder('T-bill fund|buy|1');
    await t.tick();
    const { holdings: [fund] } = await app.decryptPortfolio();
    await t.order(app, 'T-bill fund', 'sell', fund.units);
    assert.deepEqual((await app.decryptPortfolio()).holdings, []);
    await t.later(WINDOW);
    await app.settleBatch('T-bill fund|sell|1', quiet);
    await t.tick();
    const sold = await app.claimOrder('T-bill fund|sell|1');
    near(sold.fill, (203n * USD * 9_990n) / 10_010n);
    await t.tick();
    assert.equal((await app.decryptPortfolio()).cash, 797n * USD + sold.fill);

    const quotes = await app.getQuotes(), past = await app.getPriceHistory('NVDAon');
    assert.equal(quotes.NVDAon.price, PRICES.NVDAon);
    assert.ok(Math.abs(quotes.NVDAon.change - (Number(PRICES.NVDAon) / 140e6 - 1) * 100) < 1e-6);
    assert.deepEqual(past.map((p: App) => p.value), [120n * USD, 140n * USD, PRICES.NVDAon]);
    const fundPast = await app.getPriceHistory('T-bill fund');
    assert.equal(fundPast.length, 90);
    assert.ok(fundPast[0].value < fundPast[89].value);

    const record = await app.getPublicRecord();
    assert.deepEqual(record.events.map((e: App) => [e.what, !!e.handle]).reverse(), [
      ['Wrapped $1,000.00 into cUSD', false], ['Joined a buy batch for cT-bill fund', true], ['Joined a buy batch for cT-bill fund', true], ['Claimed from a buy batch for cT-bill fund', true],
      ['Joined a sell batch for cT-bill fund', true], ['Claimed from a sell batch for cT-bill fund', true],
    ]);
    assert.equal(record.balances[0].handle, await t.client.readContract({ address: t.addresses.cash, abi: (await import('../abi.ts')).abis.ConfidentialUSD, functionName: 'confidentialBalanceOf', args: [address] }));
  });

  void it('runs a plan from its first purchase to its end', async () => {
    const t = await open(), { app } = await t.join();
    await assert.rejects(app.createPlan({ symbol: 'AAPLon', every: 'week', amount: 10n * USD, budget: 1_001n * USD }), said(/more than the cash/));
    await app.createPlan({ symbol: 'AAPLon', every: 'week', amount: 40n * USD, budget: 100n * USD });
    await t.tick();
    let [plan] = await app.decryptPlans();
    assert.deepEqual([plan.symbol, plan.every, plan.amount, plan.remaining, plan.paused], ['AAPLon', 'week', 40n * USD, 60n * USD, false]);
    assert.equal((await app.decryptPortfolio()).cash, 900n * USD);
    // An order of one's own in the same batch is paid out together with the plan's.
    await t.order(app, 'AAPLon', 'buy', 60n * USD);
    await t.later(WINDOW);
    await t.keeper();
    const orders = await app.decryptOrders();
    assert.deepEqual(orders.map((o: App) => [o.id, o.state, o.amount, !!o.planId]).sort(), [['AAPLon|buy|1', 'ready', 60n * USD, false], ['AAPLon|buy|1|plan', 'ready', 40n * USD, true]]);
    await app.claimOrder('AAPLon|buy|1|plan');
    await t.tick();
    assert.ok((await app.decryptOrders()).every((o: App) => o.state === 'claimed'));
    const [x, y] = (await app.decryptActivity()).filter((a: App) => a.units), { holdings } = await app.decryptPortfolio();
    assert.equal(x.units + y.units, holdings[0].units);
    assert.deepEqual([x, y].map((a) => [a.kind, a.cash, a.budget]).sort(), [['buy', -60n * USD, 0n], ['plan-buy', 0n, -40n * USD]]);

    await app.setPlanPaused(plan.id, true);
    await t.later(8 * DAY);
    assert.equal((await t.keeper()).plans, 0);
    await app.setPlanPaused(plan.id, false); // It was due, so it runs as soon as it resumes.
    await app.topUpPlan(plan.id, 5n * USD);
    await t.tick();
    [plan] = await app.decryptPlans();
    assert.equal(plan.remaining, 25n * USD);
    assert.ok(plan.nextRun > Number((await t.client.getBlock()).timestamp) * 1000);
    assert.equal(await app.endPlan(plan.id), 25n * USD);
    await t.tick();
    assert.deepEqual(await app.decryptPlans(), []);
    assert.equal((await app.decryptPortfolio()).cash, 1_000n * USD - 60n * USD - 40n * USD - 40n * USD);
  });

  void it('keeps a limit order until its price comes, for a buy and for a sale', async () => {
    const t = await open(), { app } = await t.join(), now = PRICES.NVDAon!, steps: string[] = [];
    const create = async (side: string, limit: bigint, amount: bigint, days = 7, symbol = 'NVDAon') => { await app.createLimit({ symbol, side, limit, amount, days }, (s: string) => steps.push(s)); await t.tick(); };
    const setPrice = async (price: bigint) => { const { stock } = t.addresses.markets[0]; await t.keeper(); await send(t.chain, t.keeper_, { address: t.addresses.board, abi: abis.PriceBoard, functionName: 'setPrices', args: [[stock], [price]] }); await t.tick(); };
    const states = async () => (await app.decryptLimits()).map((l: App) => [l.id, l.side, l.state]);

    await create('buy', now - 10n * USD, 200n * USD);
    assert.deepEqual(steps, ['encrypting', 'allowing', 'saving']);
    let [order] = await app.decryptLimits();
    assert.deepEqual([order.symbol, order.side, order.limit, order.amount, order.state, order.checked], ['NVDAon', 'buy', now - 10n * USD, 200n * USD, 'waiting', null]);
    assert.equal((await app.decryptPortfolio()).cash, 1_000n * USD);
    assert.equal(await app.checkLimit('0'), 'waiting');
    await t.tick();
    assert.deepEqual([(await app.decryptOrders()).length, (await app.decryptLimits())[0].checked.price], [0, now]); // A check that joined with zero is not an order.
    await setPrice(now - 10n * USD);
    assert.equal(await app.checkLimit('0'), 'placed');
    await t.tick();
    const [placed] = await app.decryptOrders();
    assert.deepEqual([placed.symbol, placed.side, placed.amount, placed.state], ['NVDAon', 'buy', 200n * USD, 'waiting']);
    assert.deepEqual([await states(), (await app.decryptPortfolio()).cash], [[['0', 'buy', 'placed']], 800n * USD]);
    await t.later(WINDOW);
    await app.settleBatch(placed.batchId, quiet); await t.tick();
    await app.claimOrder(placed.id); await t.tick();
    const { holdings: [{ units }] } = await app.decryptPortfolio();
    await app.endLimit('0'); await t.tick();
    assert.deepEqual(await states(), []);

    // A shorter order does not shorten the permission of a longer one, and a month is within the contract's limit.
    await create('sell', now, units, 30);
    await create('sell', now, units, 1);
    await setPrice(now);
    assert.equal(await app.checkLimit('1'), 'placed'); await t.tick();
    assert.equal(await app.checkLimit('2'), 'short'); await t.tick();
    assert.deepEqual([await states(), (await app.decryptPortfolio()).holdings], [[['2', 'sell', 'waiting'], ['1', 'sell', 'placed']], []]);
    await t.later(DAY);
    assert.deepEqual((await states())[0], ['2', 'sell', 'expired']);
    const { events } = await app.getPublicRecord();
    assert.deepEqual(events.filter((e: App) => /limit/.test(e.what)).map((e: App) => [e.what, !!e.handle]), [['Created a limit order to sell cNVDAon', true], ['Created a limit order to sell cNVDAon', true], ['Created a limit order to buy cNVDAon', true]]);
  });

  void it('shares with an accountant, and stops', async () => {
    const t = await open(), [me, them, late] = [await t.join(), await t.join(0n), await t.join()];
    await assert.rejects(me.app.shareWith(me.address), said(/your own address/));
    await assert.rejects(me.app.shareWith('0x1234'), said(/not a complete address/));
    await assert.rejects(them.app.decryptClient(me.address), said(/not sharing with you/));
    await t.order(me.app, 'NVDAon', 'buy', 200n * USD);
    await t.later(WINDOW); await t.keeper();
    await me.app.claimOrder('NVDAon|buy|1');
    await t.tick(); await me.app.announceTestDividend(); await t.tick();
    await me.app.claimDividends(); // They will not see this one, because they could not read it at the time.
    await me.app.shareWith(them.address);
    await late.app.shareWith(them.address);
    await t.tick();
    assert.deepEqual([(await me.app.getAccountant()).address, (await me.app.getAccountant()).partial], [them.address, undefined]);
    assert.deepEqual((await them.app.getClients()).map((c: App) => c.address), [late.address, me.address]);
    await t.later(301); await me.app.announceTestDividend(); await t.tick();
    const mine = await me.app.decryptPortfolio(), seen = await them.app.decryptClient(me.address);
    assert.ok(mine.dividends.owed > 0n);
    assert.deepEqual(seen, { cash: mine.cash, holdings: mine.holdings, owed: mine.dividends.owed, received: 0n });
    await me.app.claimDividends();
    await t.tick();
    assert.equal((await them.app.decryptClient(me.address)).received, mine.dividends.owed);

    await me.app.stopSharing();
    await t.tick();
    assert.equal(await me.app.getAccountant(), null);
    assert.deepEqual((await them.app.getClients()).map((c: App) => c.address), [late.address]);
    await assert.rejects(them.app.decryptClient(me.address), said(/not sharing with you/));
  });

  void it('takes money back from a canceled batch, and renews an identity check', async () => {
    const t = await open(), { app, wallet, kept } = await t.join();
    await t.order(app, 'TSLAon', 'buy', 100n * USD);
    await t.later(DAY); // The last price is too old by now, and the keeper is away.
    await assert.rejects(app.settleBatch('TSLAon|buy|1', quiet), said(/price is too old/));
    assert.equal((await app.getBatch('TSLAon', 'buy', 'TSLAon|buy|1')).state, 'settling');
    await t.later(3_601);
    await app.settleBatch('TSLAon|buy|1', quiet);
    await t.tick();
    assert.equal((await app.decryptOrders())[0].state, 'canceled');
    await app.claimOrder('TSLAon|buy|1');
    await t.tick();
    assert.deepEqual([await app.decryptOrders(), (await app.decryptPortfolio()).cash], [[], 1_000n * USD]);

    // The app says so a month before the check runs out, and it can be renewed early.
    await t.later(340 * DAY);
    const early = t.visit(wallet, kept).app;
    assert.deepEqual([early.getAccount().verified, typeof early.getAccount().runsOut], [true, 'number']);
    await early.verifyIdentity({ name: '', country: 'NG', birthDate: '1990-01-01' });
    assert.deepEqual([early.getAccount().verified, early.getAccount().runsOut], [true, undefined]);

    await t.later(366 * DAY);
    const back = t.visit(wallet, kept).app;
    assert.deepEqual([back.getAccount().verified, back.getAccount().onboarded], [false, true]);
    await back.verifyIdentity({ name: '', country: 'NG', birthDate: '1990-01-01' });
    assert.equal(back.getAccount().verified, true);
  });

  void it('explains the daily limit and a wallet that says no', async () => {
    const t = await open(), { app, wallet } = await t.join();
    for (let i = 0; i < 8; i++) await app.addMoney(1_000n * USD, quiet);
    await app.addMoney(400n * USD, quiet);
    await assert.rejects(app.addMoney(1_000n * USD, quiet), said(/up to \$600.00 more today/));
    const { app: refusing } = t.visit({ ...wallet, writeContract: async () => { throw Object.assign(new Error('User rejected the request.'), { code: 4001 }); } } as unknown as Wallet);
    await refusing.connectWallet();
    await assert.rejects(refusing.addMoney(1n * USD, quiet), said(/You declined the request/));
  });

  void it('pays a plan order that was canceled back to cash', () => {
    const look = { batch: () => ({ id: 'X|buy|1', symbol: 'X', side: 'buy', state: 'canceled', rate: 0n }), planSymbol: () => 'X', assetSymbol: () => 'X' };
    const at = (kind: string, amount: bigint, time: number) => ({ kind, source: '0x1', ref: 1n, at: time, amount });
    const { orders, activity } = derive([at('join', 5n, 1), at('plan-join', 7n, 2), at('take-back', 12n, 3)], look);
    assert.deepEqual(orders, []);
    assert.deepEqual(activity.map((a: App) => [a.kind, a.cash, a.budget, a.date]), [['plan-return', 7n, -7n, 3]]);
    assert.deepEqual(derive([at('plan-join', 0n, 1)], look), { orders: [], activity: [] });
  });
});
