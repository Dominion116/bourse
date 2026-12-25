import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { zeroAddress } from 'viem';
import { DAY, setup } from './setup.js';

void describe('IdentityRegistry', () => {
  void it('records an attestation that anyone submits, until it expires', async () => {
    const { registry, alice, stranger, at, now, attest, networkHelpers } = await setup();
    const expiry = (await now()) + BigInt(DAY);
    assert.equal(await registry.read.isVerified([at(alice)]), false);
    await registry.write.submit([at(alice), expiry, await attest(at(alice), expiry)], { account: stranger.account });
    assert.equal(await registry.read.isVerified([at(alice)]), true);
    assert.equal(await registry.read.verifiedUntil([at(alice)]), expiry);
    await networkHelpers.time.increaseTo(expiry);
    assert.equal(await registry.read.isVerified([at(alice)]), false);
  });

  void it('refuses a signature from someone else, for someone else, or for another registry', async () => {
    const { registry, alice, bob, stranger, at, now, attest, viem } = await setup();
    const expiry = (await now()) + BigInt(DAY);
    const refuse = (signature: `0x${string}`) => viem.assertions.revertWithCustomError(registry.write.submit([at(alice), expiry, signature]), registry, 'InvalidSignature');
    await refuse(await attest(at(alice), expiry, stranger));
    await refuse(await attest(at(bob), expiry));
    await refuse(await attest(at(alice), expiry + 1n));
    await refuse(await attest(at(alice), expiry, undefined, at(bob)));
    await refuse('0x');
  });

  void it('refuses an expired attestation, and an old one that would shorten the current one', async () => {
    const { registry, alice, at, now, attest, verify, viem } = await setup();
    const past = await now();
    await viem.assertions.revertWithCustomError(registry.write.submit([at(alice), past, await attest(at(alice), past)]), registry, 'AttestationExpired');
    const current = await verify(at(alice), 30);
    const older = current - BigInt(DAY);
    await viem.assertions.revertWithCustomErrorWithArgs(registry.write.submit([at(alice), older, await attest(at(alice), older)]), registry, 'AttestationNotNewer', [older, current]);
    assert.ok((await verify(at(alice), 60)) > current);
  });

  void it('keeps a revoked account out even with a newer signature', async () => {
    const { registry, alice, at, now, attest, verify, viem } = await setup();
    await verify(at(alice));
    await registry.write.setRevoked([at(alice), true]);
    assert.equal(await registry.read.isVerified([at(alice)]), false);
    const expiry = (await now()) + BigInt(500 * DAY);
    await viem.assertions.revertWithCustomError(registry.write.submit([at(alice), expiry, await attest(at(alice), expiry)]), registry, 'AccountRevoked');
    await registry.write.setRevoked([at(alice), false]);
    assert.equal(await registry.read.isVerified([at(alice)]), true);
  });

  void it('stops accepting the old attester once it changes', async () => {
    const { registry, alice, stranger, at, now, attest, viem } = await setup();
    const expiry = (await now()) + BigInt(DAY);
    await registry.write.setAttester([at(stranger)]);
    await viem.assertions.revertWithCustomError(registry.write.submit([at(alice), expiry, await attest(at(alice), expiry)]), registry, 'InvalidSignature');
    await registry.write.submit([at(alice), expiry, await attest(at(alice), expiry, stranger)]);
    await viem.assertions.revertWithCustomError(registry.write.setAttester([zeroAddress]), registry, 'InvalidAttester');
  });

  void it('lets the owner add and remove Bourse contracts, but not ordinary addresses', async () => {
    const { registry, venue, alice, at, viem } = await setup();
    await registry.write.setSystemContract([venue.address, true]);
    assert.equal(await registry.read.isVerified([venue.address]), true);
    await registry.write.setSystemContract([venue.address, false]);
    assert.equal(await registry.read.isVerified([venue.address]), false);
    await viem.assertions.revertWithCustomError(registry.write.setSystemContract([at(alice), true]), registry, 'NotAContract');
  });

  void it('gives its settings to the owner alone', async () => {
    const { registry, alice, at, viem } = await setup();
    const as = { account: alice.account };
    for (const call of [() => registry.write.setAttester([at(alice)], as), () => registry.write.setRevoked([at(alice), true], as), () => registry.write.setSystemContract([registry.address, true], as)])
      await viem.assertions.revertWithCustomError(call(), registry, 'OwnableUnauthorizedAccount');
  });
});
