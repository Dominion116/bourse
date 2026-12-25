import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DAY, NOBODY, setup, SHARES, USD, WINDOW } from './setup.js';

const RATE = 40_000n; // $0.04 a share
type T = Awaited<ReturnType<typeof setup>>;
/** What a holder is owed, worked out the way the app will: the stored part plus the part since it was last counted. */
async function owed(t: T, who: T['alice'], reader = who) {
  const { asset, at } = t;
  const [stored, balance, total, counted] = await Promise.all([asset.read.owedTo([at(who)]), asset.read.confidentialBalanceOf([at(who)]), asset.read.accumulated(), asset.read.settledAt([at(who)])]);
  const read = (h: typeof stored) => (BigInt(h) === 0n ? 0n : t.decrypt(h, asset.address, reader));
  return (await read(stored)) + ((await read(balance)) * (total - counted)) / 10n ** 12n;
}
const due = (shares: bigint, rate = RATE) => (shares * rate) / SHARES;
const near = (got: bigint, fair: bigint) => assert.ok(fair - got >= 0n && fair - got <= 3n, `got ${got}, fair is ${fair}`);

void describe('Dividends', () => {
  void it('pays each holder for the shares they held, in encrypted cash', async () => {
    const t = await setup();
    const { asset, alice, bob, at, viem } = t;
    await t.verify(at(alice)); await t.verify(at(bob));
    const [a, b] = [await t.giveShares(alice, 1_000n * USD), await t.giveShares(bob, 300n * USD)];
    const funded = await t.declare(RATE);
    assert.equal(funded, ((a + b) * RATE + SHARES - 1n) / SHARES);
    near(await owed(t, alice), due(a));
    await asset.write.claimDividends(t.as(alice));
    await asset.write.claimDividends(t.as(bob));
    assert.equal(await t.cashOf(alice), due(a));
    assert.equal(await t.cashOf(bob), due(b));
    assert.equal(await owed(t, alice), 0n);
    await asset.write.claimDividends(t.as(alice)); // A second claim pays nothing.
    assert.equal(await t.cashOf(alice), due(a));
    const [event] = await asset.getEvents.DividendClaimed();
    assert.equal(event.args.account, at(alice));
    await viem.assertions.revertWithCustomError(asset.write.claimDividends(t.as(t.stranger)), asset, 'NothingOwed');
    assert.deepEqual((await asset.read.dividends()).map((d) => d.dollarsPerShare), [RATE]);
  });

  void it('stays with whoever held the shares when it was declared', async () => {
    const t = await setup();
    const { asset, alice, bob, at } = t;
    await t.verify(at(alice)); await t.verify(at(bob));
    const a = await t.giveShares(alice, 1_000n * USD);
    await t.declare(RATE);
    await asset.write.confidentialTransfer([at(bob), ...(await t.encrypt(2n * SHARES, asset.address, alice))], t.as(alice));
    near(await owed(t, alice), due(a));
    assert.equal(await owed(t, bob), 0n);
    await t.declare(3n * RATE);
    near(await owed(t, alice), due(a) + due(a - 2n * SHARES, 3n * RATE));
    near(await owed(t, bob), due(2n * SHARES, 3n * RATE));
    // New shares do not earn old dividends.
    await t.giveShares(bob, 500n * USD);
    near(await owed(t, bob), due(2n * SHARES, 3n * RATE));
  });

  void it('reaches a buyer who had not claimed their shares yet, exactly once', async () => {
    const t = await setup();
    const { asset, buy, alice, bob, at, networkHelpers } = t;
    for (const [who, amount] of [[alice, 600n * USD], [bob, 250n * USD]] as const) { await t.verify(at(who)); await t.giveCash(who, amount); }
    await t.order(alice, 600n * USD); await t.order(bob, 250n * USD);
    await networkHelpers.time.increase(WINDOW);
    const id = await t.settle(buy);
    await buy.write.claim([id, at(bob)]);
    const funded = await t.declare(RATE);
    await buy.write.claim([id, at(alice)]);
    await buy.write.claim([id, at(alice)]);
    await buy.write.claim([id, at(bob)]);
    const [a, b] = [await t.sharesOf(alice), await t.sharesOf(bob)];
    near(await owed(t, alice), due(a)); near(await owed(t, bob), due(b));
    await t.declare(RATE);
    near(await owed(t, alice), 2n * due(a));
    await asset.write.claimDividends(t.as(alice)); await asset.write.claimDividends(t.as(bob));
    near(await t.cashOf(alice), 2n * due(a) + 1n);
    assert.ok((await t.cashOf(alice)) + (await t.cashOf(bob)) <= 2n * funded);
  });

  void it('leaves a seller with the dividends declared before their order', async () => {
    const t = await setup();
    const { asset, sell, alice, at, networkHelpers } = t;
    await t.verify(at(alice));
    const a = await t.giveShares(alice, 1_000n * USD);
    await t.declare(RATE);
    await t.order(alice, a, sell.address, asset.address);
    await t.declare(RATE);
    near(await owed(t, alice), due(a));
    await networkHelpers.time.increase(WINDOW);
    await sell.write.claim([await t.settle(sell), at(alice)]);
    near(await owed(t, alice), due(a));
  });

  void it('lets the accountant read what is owed, and nobody else', async () => {
    const t = await setup();
    const { asset, alice, accountant, stranger, bob, at } = t;
    await t.verify(at(alice)); await t.verify(at(bob));
    const a = await t.giveShares(alice, 1_000n * USD);
    await t.declare(RATE);
    const move = async () => asset.write.confidentialTransfer([at(bob), ...(await t.encrypt(1n, asset.address, alice))], t.as(alice));
    await move();
    await asset.write.setObserver([at(alice), at(accountant)], t.as(alice));
    near(await owed(t, alice, accountant), due(a));
    await assert.rejects(owed(t, alice, stranger));
    await t.declare(RATE);
    await move();
    near(await owed(t, alice, accountant), due(a) + due(a - 1n));
    await asset.write.setObserver([at(alice), NOBODY], t.as(alice));
    await t.declare(RATE);
    await move();
    await assert.rejects(t.decrypt(await asset.read.owedTo([at(alice)]), asset.address, accountant));
  });

  void it('never owes more than was paid in, over many odd amounts', async () => {
    const t = await setup();
    const { asset, cash, alice, bob, carol, at } = t;
    let paidIn = 0n;
    for (const who of [alice, bob, carol]) await t.verify(at(who));
    for (const [who, dollars] of [[alice, 333_333_333n], [bob, 77_777_777n], [carol, 1_234_567n]] as const) await t.giveShares(who, dollars);
    for (const rate of [1n, 33_333n, 7n, 999_999n]) {
      paidIn += await t.declare(rate);
      await asset.write.confidentialTransfer([at(bob), ...(await t.encrypt(123_457n, asset.address, alice))], t.as(alice));
    }
    let paidOut = 0n;
    for (const who of [alice, bob, carol]) { await asset.write.claimDividends(t.as(who)); paidOut += await t.cashOf(who); }
    assert.ok(paidOut <= paidIn && paidIn - paidOut < 30n, `${paidIn} in, ${paidOut} out`);
    assert.equal(await t.fhevm.cleartextDb.readUint64({ euint64: await cash.read.confidentialBalanceOf([asset.address]) }), paidIn - paidOut);
  });

  void it('is declared by the issuer alone, for shares that exist', async () => {
    const t = await setup();
    const { asset, alice, at, viem } = t;
    await viem.assertions.revertWithCustomError(asset.write.declareDividend([RATE]), asset, 'InvalidDividend');
    await t.verify(at(alice)); await t.giveShares(alice, 100n * USD);
    await viem.assertions.revertWithCustomError(asset.write.declareDividend([0n]), asset, 'InvalidDividend');
    await viem.assertions.revertWithCustomError(asset.write.declareDividend([RATE], t.as(alice)), asset, 'OwnableUnauthorizedAccount');
    const zero = `0x${'0'.repeat(64)}` as const;
    await viem.assertions.revertWithCustomError(asset.write.creditDividend([at(alice), zero], t.as(alice)), asset, 'OnlySystemContract');
  });

  void it('is still there for a holder whose identity check has expired', async () => {
    const t = await setup();
    const { asset, alice, at, networkHelpers } = t;
    await t.verify(at(alice), 1);
    const a = await t.giveShares(alice, 100n * USD);
    await t.declare(RATE);
    await networkHelpers.time.increase(2 * DAY);
    await asset.write.claimDividends(t.as(alice));
    assert.equal(await t.cashOf(alice), due(a));
  });
});
