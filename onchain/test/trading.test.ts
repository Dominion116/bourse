import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { encodeAbiParameters } from 'viem';
import { DAY, PRICE, setup, SHARES, USD, WINDOW } from './setup.js';

const batch = (id: bigint) => encodeAbiParameters([{ type: 'uint256' }], [id]);
/** What an order is worth at the board price and the 0.1% spread, rounded down. */
const sharesFor = (dollars: bigint, price = PRICE.nvda) => (dollars * 10_000n * SHARES) / (price * 10_010n);
const dollarsFor = (shares: bigint, price = PRICE.nvda) => (shares * price * 9_990n) / (10_000n * SHARES);
/** Rounding may cost an investor a few millionths, and never pays them extra. */
const close = (got: bigint, fair: bigint) => assert.ok(fair - got >= 0n && fair - got <= 3n, `got ${got}, fair is ${fair}`);

void describe('Buy and sell batches', () => {
  void it('takes three investors from cash to shares and back', async () => {
    const t = await setup();
    const { buy, sell, asset, usd, alice, bob, carol } = t;
    const orders = [[alice, 1_000n * USD], [bob, 12_340_000n], [carol, 777_770_000n]] as const;
    for (const [who, amount] of orders) {
      await t.verify(t.at(who));
      await t.giveCash(who, 1_000n * USD);
      await t.order(who, amount);
    }
    const id = await t.settle(buy);
    const info = await buy.read.batchInfo([id]);
    assert.deepEqual([info.investors, info.total], [3, 1_790_110_000n]);
    for (const [who, amount] of orders) {
      await buy.write.claim([id, t.at(who)]);
      close(await t.sharesOf(who), sharesFor(amount));
      assert.equal(await t.cashOf(who), 1_000n * USD - amount);
    }

    const sold = [2n * SHARES, 30_000n, 4n * SHARES];
    for (const [i, [who]] of orders.entries()) await t.order(who, sold[i], sell.address, asset.address);
    const sale = await t.settle(sell);
    for (const [i, [who, amount]] of orders.entries()) {
      const before = await t.cashOf(who);
      await sell.write.claim([sale, t.at(who)]);
      close((await t.cashOf(who)) - before, dollarsFor(sold[i]));
      close(await t.sharesOf(who), sharesFor(amount) - sold[i]);
    }
    // Every encrypted share is still backed by a stock token.
    assert.ok((await asset.read.inferredTotalSupply()) >= (await Promise.all(orders.map(([who]) => t.sharesOf(who)))).reduce((a, b) => a + b, 0n));
    assert.ok((await usd.read.balanceOf([sell.address])) === 0n);
  });

  void it('keeps the size of an order private', async () => {
    const t = await setup();
    const { buy, alice, bob, stranger, at } = t;
    for (const who of [alice, bob]) { await t.verify(at(who)); await t.giveCash(who, 100n * USD); await t.order(who, 60n * USD); }
    const [mine, total] = [await buy.read.deposits([1n, at(alice)]), await buy.read.totalDeposits([1n])];
    assert.equal(await t.decrypt(mine, buy.address, alice), 60n * USD);
    for (const who of [bob, stranger]) await assert.rejects(t.decrypt(mine, buy.address, who));
    for (const who of [alice, bob, stranger]) await assert.rejects(t.decrypt(total, buy.address, who));
  });

  void it('settles a small batch only when its window ends', async () => {
    const t = await setup();
    const { buy, alice, bob, stranger, at, viem, networkHelpers } = t;
    await viem.assertions.revertWithCustomErrorWithArgs(buy.write.dispatchBatch(), buy, 'BatchNotReady', [1n, 0, 0n]);
    for (const who of [alice, bob]) { await t.verify(at(who)); await t.giveCash(who, 100n * USD); }
    await t.order(alice, 10n * USD);
    const { closesAt } = await buy.read.batchInfo([1n]);
    assert.equal(closesAt, (await t.now()) + BigInt(WINDOW));
    await t.order(bob, 10n * USD);
    await t.order(alice, 10n * USD); // Joining twice does not make two investors.
    assert.equal((await buy.read.batchInfo([1n])).investors, 2);
    assert.deepEqual(await buy.read.batchesOf([at(alice)]), [1n]);
    await viem.assertions.revertWithCustomErrorWithArgs(buy.write.dispatchBatch(), buy, 'BatchNotReady', [1n, 2, closesAt]);
    await networkHelpers.time.increaseTo(closesAt - 2n);
    await viem.assertions.revertWithCustomError(buy.write.dispatchBatch(), buy, 'BatchNotReady');
    await networkHelpers.time.increaseTo(closesAt);
    await buy.write.dispatchBatch(t.as(stranger)); // Anyone can settle.
    await buy.write.dispatchBatchCallback([...(await t.proofFor(buy, 1n))], t.as(stranger));
    await buy.write.claim([1n, at(alice)], t.as(stranger)); // A claim always pays the investor.
    close(await t.sharesOf(alice), sharesFor(20n * USD));
    await viem.assertions.revertWithCustomError(buy.write.claim([1n, at(stranger)]), buy, 'ZeroDeposits');
    await buy.write.claim([1n, at(alice)]); // A second claim pays nothing.
    close(await t.sharesOf(alice), sharesFor(20n * USD));
  });

  void it('refuses an unverified investor, and an order for a batch that has closed', async () => {
    const t = await setup();
    const { buy, cash, alice, at, viem } = t;
    await t.giveCash(alice, 100n * USD);
    await viem.assertions.revertWithCustomErrorWithArgs(t.order(alice, 10n * USD), buy, 'NotVerified', [at(alice)]);
    await t.verify(at(alice));
    await viem.assertions.revertWithCustomErrorWithArgs(t.order(alice, 10n * USD, buy.address, cash.address, batch(2n)), buy, 'BatchMovedOn', [2n, 1n]);
    assert.equal(await t.cashOf(alice), 100n * USD);
    await t.order(alice, 10n * USD, buy.address, cash.address, batch(1n));
    assert.equal(await t.cashOf(alice), 90n * USD);
  });

  void it('takes nothing when an order is larger than the balance', async () => {
    const t = await setup();
    const { buy, alice, at } = t;
    await t.verify(at(alice)); await t.giveCash(alice, 100n * USD);
    await t.order(alice, 101n * USD);
    assert.equal(await t.cashOf(alice), 100n * USD);
    assert.equal(await t.decrypt(await buy.read.deposits([1n, at(alice)]), buy.address, alice), 0n);
  });

  void it('refuses other tokens, and calls that only the batcher should make', async () => {
    const t = await setup();
    const { buy, asset, alice, at, viem } = t;
    await t.verify(at(alice)); await t.giveShares(alice, 100n * USD);
    await viem.assertions.revertWithCustomError(t.order(alice, 1n, buy.address, asset.address), buy, 'Unauthorized');
    await viem.assertions.revertWithCustomError(buy.write.trade([1n]), buy, 'Unauthorized');
  });

  void it('does not let anyone leave a batch that is open, closed or settled', async () => {
    const t = await setup();
    const { buy, alice, at, viem, networkHelpers } = t;
    await t.verify(at(alice)); await t.giveCash(alice, 100n * USD);
    await t.order(alice, 10n * USD);
    const refuse = () => viem.assertions.revertWithCustomErrorWithArgs(buy.write.quit([1n], t.as(alice)), buy, 'OnlyCanceledBatch', [1n]);
    await refuse();
    await networkHelpers.time.increase(WINDOW);
    await buy.write.dispatchBatch();
    await refuse();
    await buy.write.dispatchBatchCallback([...(await t.proofFor(buy, 1n))]);
    await refuse();
  });

  void it('waits when the price is too old, then cancels and refunds after an hour', async () => {
    const t = await setup();
    const { buy, sell, asset, board, keeper, nvda, alice, bob, at, viem, networkHelpers } = t;
    for (const who of [alice, bob]) { await t.verify(at(who)); await t.giveCash(who, 100n * USD); await t.order(who, 40n * USD); }
    const shares = await t.giveShares(alice, 200n * USD);
    await t.order(alice, shares, sell.address, asset.address);
    await networkHelpers.time.increase(DAY + 1);
    await buy.write.dispatchBatch(); await sell.write.dispatchBatch();
    const [bought, sold] = [await t.proofFor(buy, 1n), await t.proofFor(sell as never, 1n)];
    await viem.assertions.revertWithCustomError(buy.write.dispatchBatchCallback([...bought]), board, 'StalePrice');
    await networkHelpers.time.increase(3_600);
    for (const [batcher, proof] of [[buy, bought], [sell as never as typeof buy, sold]] as const) {
      await batcher.write.dispatchBatchCallback([...proof]);
      assert.equal(await batcher.read.batchState([1n]), 3);
    }
    for (const who of [alice, bob]) {
      await buy.write.quit([1n], t.as(who));
      assert.equal(await t.cashOf(who), 100n * USD);
    }
    await sell.write.quit([1n], t.as(alice));
    assert.equal(await t.sharesOf(alice), shares);
    await buy.write.quit([1n], t.as(alice)); // A second refund pays nothing.
    assert.equal(await t.cashOf(alice), 100n * USD);
    await viem.assertions.revertWithCustomError(buy.write.claim([1n, at(alice)]), buy, 'BatchUnexpectedState');

    // The next batch works as usual once the price is fresh.
    await board.write.setPrices([[nvda.address], [PRICE.nvda]], t.as(keeper));
    await t.order(alice, 50n * USD);
    await networkHelpers.time.increase(WINDOW);
    const id = await t.settle(buy);
    await buy.write.claim([id, at(alice)]);
    close((await t.sharesOf(alice)) - shares, sharesFor(50n * USD));
  });

  void it('settles after a delay if a fresh price arrives before the hour ends', async () => {
    const t = await setup();
    const { buy, board, keeper, nvda, alice, at, networkHelpers } = t;
    await t.verify(at(alice)); await t.giveCash(alice, 100n * USD); await t.order(alice, 40n * USD);
    await networkHelpers.time.increase(DAY + 1);
    await buy.write.dispatchBatch();
    const proof = await t.proofFor(buy, 1n);
    await assert.rejects(buy.write.dispatchBatchCallback([...proof]));
    await board.write.setPrices([[nvda.address], [200n * USD]], t.as(keeper));
    await buy.write.dispatchBatchCallback([...proof]);
    await buy.write.claim([1n, at(alice)]);
    close(await t.sharesOf(alice), sharesFor(40n * USD, 200n * USD));
  });

  void it('cancels at once when a batch is worth nothing, or less than the smallest share', async () => {
    const t = await setup();
    const { buy, alice, at, networkHelpers } = t;
    await t.verify(at(alice)); await t.giveCash(alice, 100n * USD);
    for (const amount of [0n, 100n]) {
      await t.order(alice, amount);
      await networkHelpers.time.increase(WINDOW);
      const id = await t.settle(buy);
      assert.equal(await buy.read.batchState([id]), 3);
      await buy.write.quit([id], t.as(alice));
      assert.equal(await t.cashOf(alice), 100n * USD);
    }
  });

  void it('rejects a wrong total for a closed batch', async () => {
    const t = await setup();
    const { buy, alice, at, networkHelpers } = t;
    await t.verify(at(alice)); await t.giveCash(alice, 100n * USD); await t.order(alice, 40n * USD);
    await networkHelpers.time.increase(WINDOW);
    await buy.write.dispatchBatch();
    const [id, total, proof] = await t.proofFor(buy, 1n);
    await assert.rejects(buy.write.dispatchBatchCallback([id, total + 1n, proof]));
    await buy.write.dispatchBatchCallback([id, total, proof]);
    await assert.rejects(buy.write.dispatchBatchCallback([id, total, proof]));
  });

  void it('shows the accountant the fill of an order', async () => {
    const t = await setup();
    const { buy, asset, alice, accountant, at, networkHelpers } = t;
    await t.verify(at(alice)); await t.giveCash(alice, 100n * USD);
    await asset.write.setObserver([at(alice), at(accountant)], t.as(alice));
    await t.order(alice, 40n * USD);
    await networkHelpers.time.increase(WINDOW);
    await buy.write.claim([await t.settle(buy), at(alice)]);
    assert.equal(await t.decrypt(await asset.read.confidentialBalanceOf([at(alice)]), asset.address, accountant), await t.sharesOf(alice));
  });

  void it('describes each route', async () => {
    const { buy, sell } = await setup();
    assert.match(await buy.read.routeDescription(), /^Buys/);
    assert.match(await sell.read.routeDescription(), /^Sells/);
  });
});
