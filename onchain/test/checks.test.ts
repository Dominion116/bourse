import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import type { Hex } from 'viem';
import { setup, SHARES, USD, WINDOW } from './setup.js';

/** Zama's limits for one transaction. The PRD keeps every transaction under 80% of both. */
const LIMIT = { total: 20_000_000, depth: 5_000_000 };
const rows: { step: string; total: string; depth: string }[] = [];
const share = (n: number, of: number) => `${n.toLocaleString('en-US')} (${((n / of) * 100).toFixed(1)}%)`;

void describe('Encrypted compute (HCU)', () => {
  after(() => console.table(rows));

  void it('works with FHECounter', async () => {
    const { viem, fhevm, alice, at } = await setup();
    const counter = await viem.deployContract('FHECounter');
    const input = await fhevm.helpers.encryptUint32({ value: 7, contractAddress: counter.address, userAddress: at(alice) });
    await counter.write.increment([input.externalEuint32, input.inputProof], { account: alice.account });
    assert.equal(await fhevm.helpers.decryptUint32({ euint32: await counter.read.getCount(), contractAddress: counter.address, userAddress: at(alice) }), 7);
  });

  /** Runs every step in its most expensive form: accountants are set, balances exist, and dividends are waiting. */
  void it('stays under 80% of the limits in every step', async () => {
    const t = await setup();
    const { fhevm, cash, asset, buy, sell, vault, limits, alice, bob, carol, accountant, at, networkHelpers } = t;
    const measure = async (step: string, tx: Hex | Promise<Hex>) => {
      const { globalHCU, maxHCUDepth } = await fhevm.computeTransactionHCU(await tx);
      rows.push({ step, total: share(globalHCU, LIMIT.total), depth: share(maxHCUDepth, LIMIT.depth) });
      assert.ok(globalHCU < LIMIT.total * 0.8 && maxHCUDepth < LIMIT.depth * 0.8, `${step} uses too much HCU`);
    };
    const people = [alice, bob, carol];
    for (const who of people) {
      await t.verify(at(who)); await t.giveCash(who, 5_000n * USD); await t.giveShares(who, 2_000n * USD);
      for (const token of [cash.address, asset.address]) await asset.write.setObserver([at(who), at(accountant)], { ...t.as(who), address: token } as never);
      await cash.write.setOperator([vault.address, 2 ** 40], t.as(who));
      for (const token of [cash.address, asset.address]) await cash.write.setOperator([limits.address, 2 ** 40], { ...t.as(who), address: token } as never);
    }
    const send = async () => asset.write.confidentialTransfer([at(bob), ...(await t.encrypt(SHARES, asset.address, alice))], t.as(alice));
    await measure('Transfer', send());
    await t.declare(40_000n);
    await measure('Transfer after a dividend', send());

    for (const [i, who] of people.entries()) { const tx = await t.order(who, 700n * USD); if (i === 2) await measure('Join a buy batch', tx); }
    await measure('Close a buy batch', buy.write.dispatchBatch());
    await measure('Trade a buy batch', buy.write.dispatchBatchCallback([...(await t.proofFor(buy, 1n))]));
    await measure('Claim shares', buy.write.claim([1n, at(alice)]));
    await t.declare(40_000n);
    await measure('Claim shares after a dividend', buy.write.claim([1n, at(bob)]));
    await measure('Claim a dividend', asset.write.claimDividends(t.as(alice)));

    await t.declare(40_000n);
    for (const [i, who] of people.entries()) { const tx = await t.order(who, SHARES, sell.address, asset.address); if (i === 2) await measure('Join a sell batch after a dividend', tx); }
    await measure('Close a sell batch', sell.write.dispatchBatch());
    await measure('Trade a sell batch', sell.write.dispatchBatchCallback([...(await t.proofFor(sell as never, 1n))]));
    await measure('Claim cash', sell.write.claim([1n, at(alice)]));

    const { encryptedValues, inputProof } = await fhevm.client.encryptValues({ values: [{ type: 'uint64', value: 100n * USD }, { type: 'uint64', value: 300n * USD }], contractAddress: vault.address, userAddress: at(alice) });
    const [amount, budget] = encryptedValues as unknown as [Hex, Hex];
    await measure('Create a plan', vault.write.createPlan([buy.address, 0, amount, budget, inputProof], t.as(alice)));
    await measure('Top up a plan', vault.write.topUp([0n, ...(await t.encrypt(USD, vault.address, alice))], t.as(alice)));
    await t.order(alice, USD);
    await measure('Run a plan', vault.write.run([0n]));
    await measure('End a plan', vault.write.endPlan([0n], t.as(alice)));

    const sealed = async () => {
      const { encryptedValues: both, inputProof: proof } = await fhevm.client.encryptValues({ values: [{ type: 'uint64', value: 182_400_000n }, { type: 'uint64', value: USD }], contractAddress: limits.address, userAddress: at(alice) });
      return [...(both as unknown as [Hex, Hex]), proof] as const;
    };
    const lastDay = Number(await t.now()) + 86_400;
    await measure('Create a limit order', limits.write.createOrder([buy.address, lastDay, ...(await sealed())], t.as(alice)));
    await limits.write.createOrder([sell.address, lastDay, ...(await sealed())], t.as(alice));
    await measure('Check a limit order to buy', limits.write.check([0n], t.as(alice)));
    await t.order(bob, SHARES, sell.address, asset.address);
    await t.declare(40_000n);
    await measure('Check a limit order to sell after a dividend', limits.write.check([1n], t.as(alice)));

    await networkHelpers.time.increase(WINDOW + 90_000); // The price is now too old, so the batch can only be canceled.
    await buy.write.dispatchBatch();
    const proof = await t.proofFor(buy, 2n);
    await networkHelpers.time.increase(3_600);
    await measure('Cancel a batch', buy.write.dispatchBatchCallback([...proof]));
    await measure('Take back a deposit', buy.write.quit([2n], t.as(alice)));
  });
});
