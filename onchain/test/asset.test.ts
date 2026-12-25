import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { setup, SHARES, USD } from './setup.js';

void describe('BourseAsset', () => {
  void it('wraps stock into encrypted shares with 6 decimals', async () => {
    const { asset, nvda, alice, at, verify, giveShares, decrypt } = await setup();
    await verify(at(alice));
    const amount = await giveShares(alice, 1_000n * USD);
    assert.equal(amount, 5_476_979n); // $1,000 ÷ ($182.40 + 0.1%)
    assert.equal(await decrypt(await asset.read.confidentialBalanceOf([at(alice)]), asset.address, alice), amount);
    assert.deepEqual([await asset.read.decimals(), await asset.read.rate()], [6, 10n ** 12n]);
    assert.equal(await nvda.read.balanceOf([asset.address]), amount * 10n ** 12n);
    assert.equal(await asset.read.inferredTotalSupply(), amount);
  });

  void it('lets only verified addresses receive shares', async () => {
    const { asset, alice, bob, at, verify, giveShares, encrypt, viem } = await setup();
    await viem.assertions.revertWithCustomErrorWithArgs(giveShares(alice, 100n * USD), asset, 'UserRestricted', [at(alice)]);
    await verify(at(bob));
    await giveShares(bob, 100n * USD);
    const send = await encrypt(1n, asset.address, bob);
    await viem.assertions.revertWithCustomErrorWithArgs(asset.write.confidentialTransfer([at(alice), ...send], { account: bob.account }), asset, 'UserRestricted', [at(alice)]);
  });

  void it('moves shares between verified addresses', async () => {
    const { asset, alice, bob, at, verify, giveShares, encrypt, decrypt } = await setup();
    await verify(at(alice)); await verify(at(bob));
    const amount = await giveShares(alice, 1_000n * USD);
    await asset.write.confidentialTransfer([at(bob), ...(await encrypt(2n * SHARES, asset.address, alice))], { account: alice.account });
    assert.equal(await decrypt(await asset.read.confidentialBalanceOf([at(alice)]), asset.address, alice), amount - 2n * SHARES);
    assert.equal(await decrypt(await asset.read.confidentialBalanceOf([at(bob)]), asset.address, bob), 2n * SHARES);
  });

  void it('stops a revoked holder, and an expired one until they renew', async () => {
    const { asset, registry, alice, bob, at, verify, giveShares, encrypt, networkHelpers, viem } = await setup();
    const expiry = await verify(at(alice), 30); await verify(at(bob));
    await giveShares(alice, 1_000n * USD);
    const send = async () => asset.write.confidentialTransfer([at(bob), ...(await encrypt(1n, asset.address, alice))], { account: alice.account });
    await registry.write.setRevoked([at(alice), true]);
    await viem.assertions.revertWithCustomErrorWithArgs(send(), asset, 'UserRestricted', [at(alice)]);
    await registry.write.setRevoked([at(alice), false]);
    await send();
    await networkHelpers.time.increaseTo(expiry);
    await viem.assertions.revertWithCustomErrorWithArgs(send(), asset, 'UserRestricted', [at(alice)]);
    await verify(at(alice));
    await send();
  });

  void it('returns the public stock token when shares are unwrapped', async () => {
    const { asset, nvda, alice, at, verify, giveShares, encrypt, fhevm } = await setup();
    await verify(at(alice));
    await giveShares(alice, 1_000n * USD);
    const dust = await nvda.read.balanceOf([at(alice)]); // wrapping leaves anything below a millionth of a share
    assert.ok(dust < 10n ** 12n);
    await asset.write.unwrap([at(alice), at(alice), ...(await encrypt(3n * SHARES, asset.address, alice))], { account: alice.account });
    const [event] = await asset.getEvents.UnwrapRequested();
    const id = event.args.unwrapRequestId!;
    const { clearValue, checkSignaturesArgs } = await fhevm.helpers.decryptPublicUint64WithSignatures({ euint64: id });
    await asset.write.finalizeUnwrap([id, clearValue, checkSignaturesArgs.decryptionProof]);
    assert.equal(await nvda.read.balanceOf([at(alice)]), dust + 3n * 10n ** 18n);
  });

  void it('shows the accountant a balance and a transfer, and lets them step down', async () => {
    const { asset, alice, bob, accountant, stranger, at, verify, giveShares, encrypt, decrypt, viem } = await setup();
    await verify(at(alice)); await verify(at(bob));
    const amount = await giveShares(alice, 1_000n * USD);
    await viem.assertions.revertWithCustomError(asset.write.setObserver([at(alice), at(stranger)], { account: stranger.account }), asset, 'Unauthorized');
    await asset.write.setObserver([at(alice), at(accountant)], { account: alice.account });
    const balance = () => asset.read.confidentialBalanceOf([at(alice)]);
    assert.equal(await decrypt(await balance(), asset.address, accountant), amount);
    await assert.rejects(decrypt(await balance(), asset.address, stranger));

    await asset.write.confidentialTransfer([at(bob), ...(await encrypt(SHARES, asset.address, alice))], { account: alice.account });
    const [event] = await asset.getEvents.ConfidentialTransfer();
    assert.equal(await decrypt(event.args.amount!, asset.address, accountant), SHARES);
    await assert.rejects(decrypt(await asset.read.confidentialBalanceOf([at(bob)]), asset.address, accountant));

    await asset.write.setObserver([at(alice), '0x0000000000000000000000000000000000000000'], { account: accountant.account });
    await asset.write.confidentialTransfer([at(bob), ...(await encrypt(SHARES, asset.address, alice))], { account: alice.account });
    await assert.rejects(decrypt(await balance(), asset.address, accountant));
  });

  void it('says which interfaces it supports, so the batcher accepts it', async () => {
    const { asset, cash } = await setup();
    for (const token of [asset, cash]) {
      assert.equal(await token.read.supportsInterface(['0x01ffc9a7']), true); // ERC-165
      assert.equal(await token.read.supportsInterface(['0xffffffff']), false);
    }
  });
});
