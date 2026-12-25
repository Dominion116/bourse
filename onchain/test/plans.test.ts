import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Address } from 'viem';
import { DAY, setup, USD, WINDOW } from './setup.js';

const WEEK = 0, MONTH = 2;
type T = Awaited<ReturnType<typeof setup>>;

async function withPlans() {
  const t = await setup();
  const { vault, cash, fhevm, at, alice, bob } = t;
  const until = 2n ** 48n - 1n;
  for (const who of [alice, bob]) {
    await t.verify(at(who)); await t.giveCash(who, 1_000n * USD);
    await cash.write.setOperator([vault.address, Number(until)], t.as(who));
  }
  const create = async (who: T['alice'], amount: bigint, budget: bigint, every = WEEK, batcher: Address = t.buy.address) => {
    const input = await fhevm.client.encryptValues({ values: [{ type: 'uint64', value: amount }, { type: 'uint64', value: budget }], contractAddress: vault.address, userAddress: at(who) });
    const [x, y] = input.encryptedValues as unknown as [`0x${string}`, `0x${string}`];
    await vault.write.createPlan([batcher, every, x, y, input.inputProof], t.as(who));
    return (await vault.read.planCount()) - 1n;
  };
  const remaining = async (who: T['alice'], id: bigint) => t.decrypt((await vault.read.getPlan([id])).remaining, vault.address, who);
  return { ...t, create, remaining };
}

void describe('PlanVault', () => {
  void it('invests the amount once per period until the budget runs out', async () => {
    const t = await withPlans();
    const { vault, buy, alice, stranger, at, viem, networkHelpers } = t;
    const id = await t.create(alice, 100n * USD, 250n * USD);
    assert.equal(await t.cashOf(alice), 750n * USD);
    assert.deepEqual(await vault.read.plansOf([at(alice)]), [id]);
    for (const [spent, left] of [[100n, 150n], [100n, 50n], [50n, 0n], [0n, 0n]]) {
      const batchId = await buy.read.currentBatchId();
      await vault.write.run([id], t.as(stranger)); // Anyone can run a plan that is due.
      assert.equal(await t.remaining(alice, id), left * USD);
      assert.equal(await t.decrypt(await buy.read.deposits([batchId, at(alice)]), buy.address, alice), spent * USD);
      const { nextRun } = await vault.read.getPlan([id]);
      await viem.assertions.revertWithCustomErrorWithArgs(vault.write.run([id]), vault, 'PlanNotDue', [id, nextRun]);
      await networkHelpers.time.increase(WINDOW);
      await buy.write.dispatchBatch();
      await networkHelpers.time.increaseTo(nextRun);
    }
    assert.equal(await t.cashOf(alice), 750n * USD);
  });

  void it('delivers the shares to the investor', async () => {
    const t = await withPlans();
    const { vault, buy, alice, bob, at, networkHelpers } = t;
    await vault.write.run([await t.create(alice, 182_582_400n, 500n * USD)]); // one share at $182.40 + 0.1%
    await t.order(bob, 50n * USD);
    await networkHelpers.time.increase(WINDOW);
    await buy.write.claim([await t.settle(buy), at(alice)]);
    assert.ok(1_000_000n - (await t.sharesOf(alice)) <= 1n);
  });

  void it('keeps the amount and the budget private', async () => {
    const t = await withPlans();
    const { vault, alice, bob, stranger } = t;
    const id = await t.create(alice, 100n * USD, 250n * USD);
    const plan = await vault.read.getPlan([id]);
    assert.equal(await t.decrypt(plan.amount, vault.address, alice), 100n * USD);
    for (const who of [bob, stranger]) for (const value of [plan.amount, plan.remaining]) await assert.rejects(t.decrypt(value, vault.address, who));
  });

  void it("does not accept a copy of someone else's encrypted amount", async () => {
    const t = await withPlans();
    const { vault, buy, alice, bob, at, fhevm } = t;
    const input = await fhevm.client.encryptValues({ values: [{ type: 'uint64', value: 5n }, { type: 'uint64', value: 9n }], contractAddress: vault.address, userAddress: at(alice) });
    const [x, y] = input.encryptedValues as unknown as [`0x${string}`, `0x${string}`];
    await assert.rejects(vault.write.createPlan([buy.address, WEEK, x, y, input.inputProof], t.as(bob)));
    await vault.write.createPlan([buy.address, WEEK, x, y, input.inputProof], t.as(alice));
  });

  void it('skips the periods it missed instead of buying several times', async () => {
    const t = await withPlans();
    const { vault, alice, networkHelpers } = t;
    const id = await t.create(alice, 10n * USD, 100n * USD);
    const first = (await vault.read.getPlan([id])).nextRun;
    await networkHelpers.time.increaseTo(first + BigInt(17 * DAY));
    await vault.write.run([id]);
    assert.equal((await vault.read.getPlan([id])).nextRun, first + BigInt(21 * DAY));
    assert.equal(await t.remaining(alice, id), 90n * USD);
  });

  void it('counts a fortnight as 14 days and a month as 30', async () => {
    const t = await withPlans();
    const { vault, alice } = t;
    for (const [every, days] of [[1, 14], [MONTH, 30]]) {
      const id = await t.create(alice, USD, USD, every);
      const { nextRun } = await vault.read.getPlan([id]);
      await vault.write.run([id]);
      assert.equal((await vault.read.getPlan([id])).nextRun, nextRun + BigInt(days * DAY));
    }
  });

  void it('pauses, resumes, tops up and ends', async () => {
    const t = await withPlans();
    const { vault, alice, viem } = t;
    const as = t.as(alice), id = await t.create(alice, 100n * USD, 250n * USD);
    await vault.write.setPaused([id, true], as);
    await viem.assertions.revertWithCustomErrorWithArgs(vault.write.run([id]), vault, 'PlanIsPaused', [id]);
    await vault.write.topUp([id, ...(await t.encrypt(50n * USD, vault.address, alice))], as);
    assert.equal(await t.remaining(alice, id), 300n * USD);
    await vault.write.setPaused([id, false], as);
    await vault.write.run([id]);
    await vault.write.endPlan([id], as);
    assert.equal(await t.cashOf(alice), 900n * USD);
    assert.equal(await t.remaining(alice, id), 0n);
    for (const call of [() => vault.write.run([id]), () => vault.write.endPlan([id], as), () => vault.write.setPaused([id, false], as)])
      await viem.assertions.revertWithCustomErrorWithArgs(call(), vault, 'PlanHasEnded', [id]);
  });

  void it('starts empty when the budget is more than the investor has', async () => {
    const t = await withPlans();
    const { vault, alice, bob } = t;
    await t.create(bob, 100n * USD, 500n * USD);
    const id = await t.create(alice, 100n * USD, 1_001n * USD);
    assert.equal(await t.remaining(alice, id), 0n);
    assert.equal(await t.cashOf(alice), 1_000n * USD);
    await vault.write.run([id]); // It can't spend another investor's budget.
    await vault.write.endPlan([id], t.as(alice));
    assert.equal(await t.cashOf(alice), 1_000n * USD);
    assert.equal(await t.remaining(bob, 0n), 500n * USD);
  });

  void it('needs permission to take cash', async () => {
    const t = await withPlans();
    await t.cash.write.setOperator([t.vault.address, 0], t.as(t.alice));
    await assert.rejects(t.create(t.alice, USD, USD));
  });

  void it('waits for an investor whose identity check has expired', async () => {
    const t = await withPlans();
    const { vault, registry, buy, alice, at, viem } = t;
    const id = await t.create(alice, 100n * USD, 250n * USD);
    await registry.write.setRevoked([at(alice), true]);
    await viem.assertions.revertWithCustomErrorWithArgs(vault.write.run([id]), buy, 'NotVerified', [at(alice)]);
    assert.equal(await t.remaining(alice, id), 250n * USD);
    await vault.write.endPlan([id], t.as(alice)); // The unspent cash is never locked.
    assert.equal(await t.cashOf(alice), 1_000n * USD);
  });

  void it('belongs to the investor, and buys only through known batchers', async () => {
    const t = await withPlans();
    const { vault, sell, alice, bob, viem, at } = t;
    const id = await t.create(alice, USD, USD);
    const input = await t.encrypt(USD, vault.address, bob);
    for (const call of [() => vault.write.endPlan([id], t.as(bob)), () => vault.write.setPaused([id, true], t.as(bob)), () => vault.write.topUp([id, ...input], t.as(bob))])
      await viem.assertions.revertWithCustomErrorWithArgs(call(), vault, 'NotYourPlan', [id, at(bob)]);
    await viem.assertions.revertWithCustomErrorWithArgs(vault.read.getPlan([9n]), vault, 'UnknownPlan', [9n]);
    await viem.assertions.revertWithCustomError(t.create(alice, USD, USD, WEEK, sell.address), vault, 'UnknownBatcher');
    await viem.assertions.revertWithCustomError(vault.write.addBatcher([sell.address], t.as(bob)), vault, 'OwnableUnauthorizedAccount');
  });
});
