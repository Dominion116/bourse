import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Address } from 'viem';
import { DAY, PRICE, setup, SHARES, USD, WINDOW } from './setup.js';

type T = Awaited<ReturnType<typeof setup>>;
const LATER = 2 ** 40;

async function withLimits() {
  const t = await setup();
  const { limits, cash, asset, fhevm, at, alice, bob, keeper, nvda, board } = t;
  for (const who of [alice, bob]) {
    await t.verify(at(who)); await t.giveCash(who, 1_000n * USD);
    for (const token of [cash.address, asset.address]) await cash.write.setOperator([limits.address, LATER], { ...t.as(who), address: token } as never);
  }
  const input = async (who: T['alice'], limit: bigint, amount: bigint) => {
    const { encryptedValues, inputProof } = await fhevm.client.encryptValues({ values: [{ type: 'uint64', value: limit }, { type: 'uint64', value: amount }], contractAddress: limits.address, userAddress: at(who) });
    const [x, y] = encryptedValues as unknown as [`0x${string}`, `0x${string}`];
    return [x, y, inputProof] as const;
  };
  const expiry = async (days = 7) => Number(await t.now()) + days * DAY;
  const create = async (who: T['alice'], batcher: Address, limit: bigint, amount: bigint, until?: number) => {
    await limits.write.createOrder([batcher, until ?? await expiry(), ...(await input(who, limit, amount))], t.as(who));
    return (await limits.read.orderCount()) - 1n;
  };
  const remaining = async (who: T['alice'], id: bigint) => t.decrypt((await limits.read.getOrder([id])).remaining, limits.address, who);
  const check = (id: bigint) => limits.write.check([id], t.as(keeper));
  const setPrice = (price: bigint) => board.write.setPrices([[nvda.address], [price]], t.as(keeper));
  const deposit = async (who: T['alice'], batcher: T['buy'] | T['sell'], id: bigint) => t.decrypt(await (batcher as T['buy']).read.deposits([id, at(who)]), batcher.address, who);
  return { ...t, input, expiry, create, remaining, check, setPrice, deposit };
}

void describe('LimitOrders', () => {
  void it('buys when the price falls to the limit, and only once', async () => {
    const t = await withLimits(), { buy, alice, at } = t;
    const id = await t.create(alice, buy.address, 180n * USD, 300n * USD);
    assert.equal(await t.cashOf(alice), 1_000n * USD); // The cash stays with the investor.
    await t.check(id);
    assert.deepEqual([await t.cashOf(alice), await t.remaining(alice, id), await t.deposit(alice, buy, 1n)], [1_000n * USD, 300n * USD, 0n]);
    await t.setPrice(180_000_001n); await t.check(id);
    assert.equal(await t.remaining(alice, id), 300n * USD);
    await t.setPrice(180n * USD); await t.check(id);
    assert.deepEqual([await t.cashOf(alice), await t.remaining(alice, id), await t.deposit(alice, buy, 1n)], [700n * USD, 0n, 300n * USD]);
    await t.setPrice(170n * USD); await t.check(id);
    assert.equal(await t.cashOf(alice), 700n * USD);
    const order = await t.limits.read.getOrder([id]);
    assert.deepEqual([order.checkedPrice, await t.decrypt(order.amount, t.limits.address, alice), await t.decrypt(order.limit, t.limits.address, alice)], [170n * USD, 300n * USD, 180n * USD]);

    await t.networkHelpers.time.increase(WINDOW);
    await buy.write.claim([await t.settle(buy), at(alice)]);
    const fair = (300n * USD * USD * 10_000n) / (170n * USD * 10_010n);
    assert.ok(fair - (await t.sharesOf(alice)) <= 1n);
  });

  void it('sells when the price rises to the limit, and only once', async () => {
    const t = await withLimits(), { sell, alice, at } = t;
    const held = await t.giveShares(alice, 400n * USD);
    const id = await t.create(alice, sell.address, 190n * USD, SHARES);
    await t.check(id);
    await t.setPrice(189_999_999n); await t.check(id);
    assert.deepEqual([await t.sharesOf(alice), await t.remaining(alice, id)], [held, SHARES]);
    await t.setPrice(190n * USD); await t.check(id);
    await t.setPrice(200n * USD); await t.check(id);
    assert.deepEqual([await t.sharesOf(alice), await t.remaining(alice, id), await t.deposit(alice, sell, 1n)], [held - SHARES, 0n, SHARES]);
    await t.networkHelpers.time.increase(WINDOW);
    await sell.write.claim([await t.settle(sell), at(alice)]);
    assert.ok(1_199_800_000n - (await t.cashOf(alice)) <= 1n); // $200 minus 0.1%
  });

  void it('looks the same from outside whether or not the price was reached', async () => {
    const t = await withLimits(), { buy, limits, alice, bob, stranger, viem, at } = t;
    const ids = [await t.create(alice, buy.address, 100n * USD, 300n * USD), await t.create(bob, buy.address, 500n * USD, 300n * USD)];
    await t.verify(at(t.carol)); await t.giveCash(t.carol, USD); await t.order(t.carol, USD); // The first order in a batch opens it.
    const client = await viem.getPublicClient(), logs: string[][] = [];
    for (const id of ids) {
      const { logs: all } = await client.getTransactionReceipt({ hash: await t.check(id) });
      logs.push(all.map((l) => `${l.address} ${l.topics[0]}`));
      const { limit, amount, remaining } = await limits.read.getOrder([id]);
      for (const value of [limit, amount, remaining]) for (const who of [stranger, t.keeper]) await assert.rejects(t.decrypt(value, limits.address, who));
    }
    assert.ok(logs[0].length > 5);
    assert.deepEqual(logs[1], logs[0]);
    assert.deepEqual([await t.remaining(alice, ids[0]), await t.remaining(bob, ids[1])], [300n * USD, 0n]);
  });

  void it('joins the same batch as orders of other kinds', async () => {
    const t = await withLimits(), { buy, alice, bob } = t;
    await t.order(bob, 50n * USD);
    await t.order(alice, 20n * USD);
    await t.check(await t.create(alice, buy.address, PRICE.nvda, 30n * USD));
    assert.equal((await buy.read.batchInfo([1n])).investors, 2);
    assert.equal(await t.deposit(alice, buy, 1n), 50n * USD);
  });

  void it('waits while the investor has too little', async () => {
    const t = await withLimits(), { buy, sell, alice, bob } = t;
    const id = await t.create(alice, buy.address, 200n * USD, 1_500n * USD);
    await t.check(id);
    assert.deepEqual([await t.cashOf(alice), await t.remaining(alice, id)], [1_000n * USD, 1_500n * USD]);
    await t.giveCash(alice, 500n * USD);
    await t.check(id);
    assert.deepEqual([await t.cashOf(alice), await t.remaining(alice, id)], [0n, 0n]);
    const none = await t.create(bob, sell.address, USD, SHARES);
    await t.check(none); // Somebody who never owned a share sends nothing.
    assert.equal(await t.remaining(bob, none), SHARES);
  });

  void it('can only be checked by the keeper and the investor', async () => {
    const t = await withLimits(), { limits, buy, alice, bob, stranger, at, viem } = t;
    const id = await t.create(alice, buy.address, 200n * USD, USD);
    for (const who of [bob, stranger]) await viem.assertions.revertWithCustomErrorWithArgs(limits.write.check([id], t.as(who)), limits, 'NotYourOrder', [id, at(who)]);
    await limits.write.check([id], t.as(alice));
    assert.equal(await t.remaining(alice, id), 0n);
  });

  void it('ends when the investor says so, or on its last day', async () => {
    const t = await withLimits(), { limits, buy, alice, bob, at, viem, networkHelpers } = t;
    const [first, second] = [await t.create(alice, buy.address, 200n * USD, USD), await t.create(alice, buy.address, 200n * USD, USD, await t.expiry(1))];
    assert.deepEqual(await limits.read.ordersOf([at(alice)]), [first, second]);
    await viem.assertions.revertWithCustomErrorWithArgs(limits.write.endOrder([first], t.as(bob)), limits, 'NotYourOrder', [first, at(bob)]);
    await limits.write.endOrder([first], t.as(alice));
    await viem.assertions.revertWithCustomErrorWithArgs(t.check(first), limits, 'OrderIsOver', [first]);
    await viem.assertions.revertWithCustomErrorWithArgs(limits.write.endOrder([first], t.as(alice)), limits, 'OrderIsOver', [first]);
    await networkHelpers.time.increaseTo((await limits.read.getOrder([second])).expiry);
    await viem.assertions.revertWithCustomErrorWithArgs(t.check(second), limits, 'OrderIsOver', [second]);
    await viem.assertions.revertWithCustomErrorWithArgs(limits.read.getOrder([9n]), limits, 'UnknownOrder', [9n]);
    assert.equal(await t.cashOf(alice), 1_000n * USD);
  });

  void it('stops when the investor takes the permission back, fails the identity check, or the price is old', async () => {
    const t = await withLimits(), { limits, buy, cash, board, registry, alice, at, viem } = t;
    const id = await t.create(alice, buy.address, 200n * USD, USD);
    await cash.write.setOperator([limits.address, 0], t.as(alice));
    await viem.assertions.revertWithCustomError(t.check(id), cash, 'ERC7984UnauthorizedSpender');
    await cash.write.setOperator([limits.address, LATER], t.as(alice));
    await registry.write.setRevoked([at(alice), true]);
    await viem.assertions.revertWithCustomErrorWithArgs(t.check(id), buy, 'NotVerified', [at(alice)]);
    await registry.write.setRevoked([at(alice), false]);
    await t.networkHelpers.time.increase(DAY + 1);
    await viem.assertions.revertWithCustomError(t.check(id), board, 'StalePrice');
  });

  void it('refuses a bad date, an unknown batcher and a copied input', async () => {
    const t = await withLimits(), { limits, buy, alice, bob, stranger, viem, at } = t;
    for (const until of [Number(await t.now()), await t.expiry(31)]) await viem.assertions.revertWithCustomErrorWithArgs(t.create(alice, buy.address, USD, USD, until), limits, 'InvalidExpiry', [until]);
    await viem.assertions.revertWithCustomErrorWithArgs(t.create(alice, at(stranger), USD, USD), limits, 'UnknownBatcher', [at(stranger)]);
    await viem.assertions.revertWithCustomError(limits.write.addBatcher([buy.address], t.as(bob)), limits, 'OwnableUnauthorizedAccount');
    const input = await t.input(alice, 150n * USD, USD), until = await t.expiry();
    await assert.rejects(limits.write.createOrder([buy.address, until, ...input], t.as(bob)));
    await limits.write.createOrder([buy.address, until, ...input], t.as(alice));
  });
});
