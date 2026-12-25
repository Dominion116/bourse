import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { setup, SHARES, USD } from './setup.js';

const RATE = 250_000n; // $0.25 a share

/** An asset that belongs to a test issuer with $1,000, and one investor who holds it. */
async function open() {
  const t = await setup();
  const { viem, usd, cash, registry, history, nvda, owner, alice, at } = t;
  const issuer = await viem.deployContract('TestIssuer', [at(owner), usd.address]);
  const token = await viem.deployContract('BourseAsset', [issuer.address, nvda.address, cash.address, registry.address, 'Test', 'T', '']);
  await history.write.addWriter([token.address]);
  await usd.write.mint([issuer.address, 1_000n * USD]);
  await t.verify(at(alice));
  return { ...t, issuer, token, shares: await t.giveShares(alice, 1_000n * USD, token) };
}

void describe('TestIssuer', () => {
  void it('lets anyone announce a dividend, once every five minutes', async () => {
    const t = await open();
    const { viem, usd, issuer, token, shares, alice, stranger, networkHelpers } = t;
    const announce = () => issuer.write.announce([token.address], t.as(stranger));
    await viem.assertions.revertWithCustomErrorWithArgs(announce(), issuer, 'NoDividend', [token.address]);
    await issuer.write.setRate([token.address, RATE]);
    await announce();
    assert.equal(await usd.read.balanceOf([issuer.address]), 1_000n * USD - (shares * RATE + SHARES - 1n) / SHARES);
    await token.write.claimDividends(t.as(alice));
    assert.equal(await t.cashOf(alice), (shares * RATE) / SHARES);

    const next = (await issuer.read.lastAt([token.address])) + 300n;
    await viem.assertions.revertWithCustomErrorWithArgs(announce(), issuer, 'TooEarly', [next]);
    await networkHelpers.time.increaseTo(next);
    await announce();
    assert.equal((await token.read.dividends()).length, 2);
  });

  void it('is run by its owner, who can hand an asset to another issuer', async () => {
    const t = await open();
    const { viem, issuer, token, bob, stranger, at } = t;
    for (const attempt of [issuer.write.setRate([token.address, RATE], t.as(stranger)), issuer.write.handOver([token.address, at(stranger)], t.as(stranger))])
      await viem.assertions.revertWithCustomErrorWithArgs(attempt, issuer, 'OwnableUnauthorizedAccount', [at(stranger)]);
    await issuer.write.handOver([token.address, at(bob)]);
    await token.write.acceptOwnership(t.as(bob));
    assert.equal((await token.read.owner()).toLowerCase(), at(bob).toLowerCase());
  });
});
