import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { encodeAbiParameters, getAddress, type Hex } from 'viem';
import { DAY, NOBODY, setup, SHARES, USD, WINDOW } from './setup.js';

const KINDS = ['Deposit', 'Join', 'PlanJoin', 'Claim', 'TakeBack', 'PlanFund', 'PlanReturn', 'Dividend'];
type T = Awaited<ReturnType<typeof setup>>;

/** Reads an account's history the way the app does: one call, then one contract to decrypt from. */
async function read(t: T, who: T['alice']) {
  const entries = await t.history.read.entriesOf([t.at(who)]);
  return Promise.all(entries.map(async (e) => ({
    kind: KINDS[e.kind], source: getAddress(e.source), ref: Number(e.ref), at: BigInt(e.at),
    amount: e.kind === 0 ? BigInt(e.amount) : await t.decrypt(e.amount, t.history.address, who),
  })));
}

void describe('AccountHistory', () => {
  void it('keeps a whole account: money in, trades, a dividend and a plan', async () => {
    const t = await setup();
    const { buy, sell, asset, cash, vault, fhevm, alice, bob, stranger, at } = t;
    await t.verify(at(alice)); await t.verify(at(bob));
    await t.giveCash(alice, 1_000n * USD); await t.giveCash(bob, 1_000n * USD);
    const start = await t.now();
    await t.order(alice, 200n * USD); await t.order(bob, 100n * USD);
    await t.networkHelpers.time.increase(WINDOW);
    await t.settle(buy);
    await buy.write.claim([1n, at(alice)], t.as(stranger));
    const shares = await t.sharesOf(alice);
    await t.declare(250_000n);
    await asset.write.claimDividends(t.as(alice));
    await t.order(alice, SHARES / 2n, sell.address, asset.address);
    await t.networkHelpers.time.increase(WINDOW);
    await t.settle(sell);
    const before = await t.cashOf(alice);
    await sell.write.claim([1n, at(alice)], t.as(alice));
    const sold = (await t.cashOf(alice)) - before;

    await cash.write.setOperator([vault.address, 2 ** 40], t.as(alice));
    const { encryptedValues, inputProof } = await fhevm.client.encryptValues({ values: [{ type: 'uint64', value: 10n * USD }, { type: 'uint64', value: 30n * USD }], contractAddress: vault.address, userAddress: at(alice) });
    const [amount, budget] = encryptedValues as unknown as [Hex, Hex];
    await vault.write.createPlan([buy.address, 0, amount, budget, inputProof], t.as(alice));
    await vault.write.run([0n], t.as(stranger));
    await vault.write.topUp([0n, ...(await t.encrypt(5n * USD, vault.address, alice))], t.as(alice));
    await vault.write.endPlan([0n], t.as(alice));

    const got = await read(t, alice);
    const [B, S, A, C, V] = [buy, sell, asset, cash, vault].map((c) => getAddress(c.address));
    assert.deepEqual(got.map(({ kind, source, ref, amount }) => [kind, source, ref, amount]), [
      ['Deposit', C, 0, 1_000n * USD],
      ['Join', B, 1, 200n * USD], ['Claim', B, 1, shares],
      ['Dividend', A, 0, (shares * 250_000n) / SHARES],
      ['Join', S, 1, SHARES / 2n], ['Claim', S, 1, sold],
      ['PlanFund', V, 0, 30n * USD], ['PlanJoin', B, 2, 10n * USD], ['PlanFund', V, 0, 5n * USD], ['PlanReturn', V, 0, 25n * USD],
    ]);
    for (const [i, e] of got.entries()) assert.ok(e.at >= (i ? got[i - 1].at : start - 60n) && e.at <= (await t.now()));
    // What the history says adds up to the balance.
    assert.equal(await t.cashOf(alice), 1_000n * USD - 200n * USD + got[3].amount + sold - 30n * USD - 5n * USD + 25n * USD);
    // Nobody else can read an amount in it.
    const { amount: handle } = (await t.history.read.entriesOf([at(alice)]))[1];
    await assert.rejects(t.decrypt(handle, t.history.address, stranger));
  });

  void it("cannot be filled by somebody else", async () => {
    const t = await setup();
    const { buy, usd, cash, history, alice, stranger, at, viem } = t;
    await t.verify(at(alice)); await t.giveCash(alice, 100n * USD);
    // Money that a stranger wraps for this account arrives, but it adds nothing here.
    await usd.write.mint([at(stranger), USD]);
    await usd.write.transferAndCall([cash.address, USD, at(alice)], t.as(stranger));
    assert.equal(await t.cashOf(alice), 101n * USD);
    await t.order(alice, 10n * USD);
    await t.networkHelpers.time.increase(WINDOW);
    await t.settle(buy);
    for (let i = 0; i < 3; i++) await buy.write.claim([1n, at(alice)], t.as(stranger));
    assert.deepEqual((await read(t, alice)).map((e) => e.kind), ['Deposit', 'Join', 'Claim']);

    const some = await cash.read.confidentialBalanceOf([at(alice)]);
    for (const attempt of [history.write.record([at(alice), 0, 0n, some], t.as(stranger)), history.write.recordDeposit([at(alice), USD], t.as(stranger)), history.write.recordShare([at(alice), at(stranger)], t.as(stranger))])
      await viem.assertions.revertWithCustomErrorWithArgs(attempt, history, 'OnlyWriter', [at(stranger)]);
    await viem.assertions.revertWithCustomErrorWithArgs(history.write.addWriter([at(stranger)], t.as(stranger)), history, 'OwnableUnauthorizedAccount', [at(stranger)]);
  });

  void it('records a deposit that came back from a canceled batch', async () => {
    const t = await setup();
    const { buy, alice, at } = t;
    await t.verify(at(alice)); await t.giveCash(alice, 100n * USD);
    await t.order(alice, 0n); await t.order(alice, 40n * USD, buy.address, t.cash.address, encodeAbiParameters([{ type: 'uint256' }], [1n]));
    await t.networkHelpers.time.increase(WINDOW);
    await buy.write.dispatchBatch();
    await t.networkHelpers.time.increase(DAY); // The price is now too old, so the batch is canceled.
    await buy.write.dispatchBatchCallback([...(await t.proofFor(buy, 1n))]);
    await buy.write.quit([1n], t.as(alice));
    await buy.write.quit([1n], t.as(alice));
    assert.deepEqual((await read(t, alice)).map((e) => [e.kind, e.amount]), [['Deposit', 100n * USD], ['Join', 0n], ['Join', 40n * USD], ['TakeBack', 40n * USD]]);
    assert.equal(await t.cashOf(alice), 100n * USD);
  });

  void it('tells accountants who shares with them', async () => {
    const t = await setup();
    const { cash, history, alice, bob, accountant, at } = t;
    const name = (who: T['alice'], observer: `0x${string}`) => cash.write.setObserver([at(who), observer], t.as(who));
    await name(alice, at(accountant));
    const first = await t.now();
    await name(alice, at(accountant)); // Naming the same person again changes nothing.
    await name(bob, at(accountant));
    await name(bob, NOBODY);
    assert.deepEqual((await history.read.sharesWith([at(accountant)])).map((s) => [getAddress(s.client), BigInt(s.since)]), [[at(alice), first], [at(bob), first + 2n]]);
    assert.equal(BigInt(await history.read.sharedSince([at(alice)])), first);
    assert.deepEqual(await Promise.all([alice, bob].map((w) => cash.read.observer([at(w)]))), [at(accountant), NOBODY]);
  });
});
