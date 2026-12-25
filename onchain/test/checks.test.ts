import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { encodeAbiParameters, type Hex } from 'viem';
import { PRICE, setup, SHARES, USD } from './setup.js';

/** Zama's limits for one transaction. The PRD keeps every transaction under 80% of both. */
const LIMIT = { total: 20_000_000, depth: 5_000_000 };
const rows: { step: string; total: string; depth: string }[] = [];
const share = (n: number, of: number) => `${n.toLocaleString('en-US')} (${((n / of) * 100).toFixed(1)}%)`;

void describe('Day-1 checks', () => {
  after(() => console.table(rows));

  const meter = (fhevm: Awaited<ReturnType<typeof setup>>['fhevm']) => async (step: string, tx: Promise<Hex>) => {
    const { globalHCU, maxHCUDepth } = await fhevm.computeTransactionHCU(await tx);
    rows.push({ step, total: share(globalHCU, LIMIT.total), depth: share(maxHCUDepth, LIMIT.depth) });
    assert.ok(globalHCU < LIMIT.total * 0.8 && maxHCUDepth < LIMIT.depth * 0.8, `${step} uses too much HCU`);
  };

  void it('encrypts, adds and decrypts with FHECounter', async () => {
    const { viem, fhevm, alice, at } = await setup();
    const counter = await viem.deployContract('FHECounter');
    const input = await fhevm.helpers.encryptUint32({ value: 7, contractAddress: counter.address, userAddress: at(alice) });
    await counter.write.increment([input.externalEuint32, input.inputProof], { account: alice.account });
    assert.equal(await fhevm.helpers.decryptUint32({ euint32: await counter.read.getCount(), contractAddress: counter.address, userAddress: at(alice) }), 7);
  });

  void it('settles dividends inside a transfer within budget', async () => {
    const { viem, fhevm, nvda, registry, alice, bob, accountant, at, verify, giveShares, encrypt, decrypt, asset } = await setup();
    const measure = meter(fhevm);
    const check = await viem.deployContract('DividendCheck', [nvda.address, registry.address]);
    await verify(at(alice)); await verify(at(bob));
    const [a, b] = [await giveShares(alice, 1_000n * USD, check as never), await giveShares(bob, 500n * USD, check as never)];
    await giveShares(alice, 1_000n * USD); await giveShares(bob, 500n * USD);
    for (const who of [alice, bob]) {
      await check.write.setObserver([at(who), at(accountant)], { account: who.account });
      await asset.write.setObserver([at(who), at(accountant)], { account: who.account });
    }

    const send = async (token: typeof asset) => token.write.confidentialTransfer([at(bob), ...(await encrypt(SHARES, token.address, alice))], { account: alice.account });
    await measure('Transfer, no dividends', send(asset));
    await check.write.declare([40_000n]); // $0.04 a share
    await measure('Transfer that settles both sides', send(check as never));
    const owed = async (who: typeof alice) => decrypt(await check.read.owedTo([at(who)]), check.address, who);
    assert.deepEqual([await owed(alice), await owed(bob)], [(a * 40_000n) / SHARES, (b * 40_000n) / SHARES]);
  });

  void it('runs a batch of three investors within budget and at a fair price', async () => {
    const { viem, fhevm, usd, cash, venue, registry, tsla, alice, bob, carol, at, verify, encrypt, decrypt } = await setup();
    const measure = meter(fhevm);
    const asset = await viem.deployContract('BourseAsset', [tsla.address, registry.address, 'Confidential Tesla (testnet mock)', 'cTSLAon', '']);
    const batcher = await viem.deployContract('BatcherCheck', [cash.address, asset.address, venue.address]);
    await registry.write.setSystemContract([batcher.address, true]);

    const orders = [[alice, 1_000n * USD], [bob, 12_340_000n], [carol, 777_770_000n]] as const;
    for (const [i, [who, amount]] of orders.entries()) {
      await verify(at(who));
      await usd.write.faucetAndCall([cash.address, 1_000n * USD, '0x'], { account: who.account });
      const join = cash.write.confidentialTransferAndCall([batcher.address, ...(await encrypt(amount, cash.address, who)), '0x'], { account: who.account });
      await (i ? measure(`Join a batch (investor ${i + 1})`, join) : measure('Join an empty batch', join));
    }

    await measure('Dispatch', batcher.write.dispatchBatch());
    const id = await batcher.read.unwrapRequestId([1n]);
    const { clearValue, checkSignaturesArgs } = await fhevm.helpers.decryptPublicUint64WithSignatures({ euint64: id });
    assert.equal(clearValue, orders.reduce((sum, [, amount]) => sum + amount, 0n));
    await measure('Settle', batcher.write.dispatchBatchCallback([1n, clearValue, checkSignaturesArgs.decryptionProof]));

    for (const [i, [who, amount]] of orders.entries()) {
      await measure(`Claim (investor ${i + 1})`, batcher.write.claim([1n, at(who)]));
      const got = await decrypt(await asset.read.confidentialBalanceOf([at(who)]), asset.address, who);
      const fair = (amount * 10_000n * SHARES) / (PRICE.tsla * 10_010n);
      // Rounding costs an investor at most a few millionths of a share, whatever they ordered.
      assert.ok(fair - got >= 0n && fair - got <= 3n, `investor ${i + 1} got ${got}, fair is ${fair}`);
    }
    assert.equal(encodeAbiParameters([{ type: 'uint64' }], [clearValue]), checkSignaturesArgs.abiEncodedCleartexts);
  });
});
