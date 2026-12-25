import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generatePrivateKey, privateKeyToAddress } from 'viem/accounts';
import { parseEther } from 'viem';
import { DAY, setup } from './setup.js';

const AMOUNT = parseEther('0.002');
const someone = () => privateKeyToAddress(generatePrivateKey());

void describe('GasDrip', () => {
  const open = async () => { const t = await setup(); return { ...t, drip: await t.viem.deployContract('GasDrip', [t.at(t.owner), t.at(t.keeper)], { value: parseEther('0.1') }), client: await t.viem.getPublicClient() }; };

  void it('gives a new address a little tBNB, once a day', async () => {
    const { drip, keeper, as, client, viem, networkHelpers, now } = await open();
    const to = someone();
    await drip.write.drip([to], as(keeper));
    assert.equal(await client.getBalance({ address: to }), AMOUNT);
    await viem.assertions.revertWithCustomErrorWithArgs(drip.write.drip([to], as(keeper)), drip, 'HasEnough', [to]);
    await networkHelpers.setBalance(to, 0n);
    const availableAt = (await drip.read.lastDripAt([to])) + BigInt(DAY);
    await viem.assertions.revertWithCustomErrorWithArgs(drip.write.drip([to], as(keeper)), drip, 'TooSoon', [to, availableAt]);
    await networkHelpers.time.increaseTo(availableAt);
    await drip.write.drip([to], as(keeper));
    assert.ok((await now()) >= availableAt);
  });

  void it('stops for the day at its limit', async () => {
    const { drip, keeper, as, viem, networkHelpers } = await open();
    await drip.write.setLimits([AMOUNT, AMOUNT * 2n]);
    await drip.write.drip([someone()], as(keeper)); await drip.write.drip([someone()], as(keeper));
    await viem.assertions.revertWithCustomError(drip.write.drip([someone()], as(keeper)), drip, 'DailyLimitReached');
    await networkHelpers.time.increase(DAY);
    await drip.write.drip([someone()], as(keeper));
  });

  void it('obeys its operator and owner alone', async () => {
    const { drip, owner, alice, at, as, usd, keeper, client, viem } = await open();
    await viem.assertions.revertWithCustomError(drip.write.drip([someone()]), drip, 'OnlyOperator');
    for (const call of [() => drip.write.setOperator([at(alice)], as(alice)), () => drip.write.setLimits([1n, 1n], as(alice)), () => drip.write.withdraw([at(alice), 1n], as(alice))])
      await viem.assertions.revertWithCustomError(call(), drip, 'OwnableUnauthorizedAccount');
    await viem.assertions.revertWithCustomError(drip.write.drip([usd.address], as(keeper)), drip, 'TransferFailed');
    await drip.write.setOperator([at(alice)]);
    await drip.write.drip([someone()], as(alice));
    await owner.sendTransaction({ to: drip.address, value: AMOUNT });
    const to = someone();
    await drip.write.withdraw([to, parseEther('0.1')]);
    assert.equal(await client.getBalance({ address: to }), parseEther('0.1'));
    assert.equal(await client.getBalance({ address: drip.address }), 0n);
  });
});
