import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { zeroAddress } from 'viem';
import { DAY, setup, USD } from './setup.js';

void describe('MockUSD and cUSD', () => {
  void it('gives test dollars up to the limit for a request and for a day', async () => {
    const { usd, alice, at, viem, networkHelpers } = await setup();
    const as = { account: alice.account };
    await usd.write.faucet([1_000n * USD], as);
    assert.equal(await usd.read.balanceOf([at(alice)]), 1_000n * USD);
    await viem.assertions.revertWithCustomError(usd.write.faucet([1_000n * USD + 1n], as), usd, 'InvalidAmount');
    await viem.assertions.revertWithCustomError(usd.write.faucet([0n], as), usd, 'InvalidAmount');
    for (let i = 0; i < 9; i++) await usd.write.faucet([1_000n * USD], as);
    assert.equal(await usd.read.faucetRemaining([at(alice)]), 0n);
    await viem.assertions.revertWithCustomErrorWithArgs(usd.write.faucet([1n], as), usd, 'DailyLimitReached', [at(alice), 0n]);
    await networkHelpers.time.increase(DAY);
    await usd.write.faucet([1n], as);
  });

  void it('lets only the owner mint outside the faucet', async () => {
    const { usd, alice, at, viem } = await setup();
    await viem.assertions.revertWithCustomError(usd.write.mint([at(alice), USD], { account: alice.account }), usd, 'OwnableUnauthorizedAccount');
  });

  void it('adds encrypted money in one transaction', async () => {
    const { usd, cash, alice, at, decrypt } = await setup();
    await usd.write.faucetAndCall([cash.address, 500n * USD, '0x'], { account: alice.account });
    assert.equal(await decrypt(await cash.read.confidentialBalanceOf([at(alice)]), cash.address, alice), 500n * USD);
    assert.equal(await usd.read.balanceOf([cash.address]), 500n * USD);
    assert.equal(await usd.read.faucetRemaining([at(alice)]), 9_500n * USD);
    assert.equal(await cash.read.decimals(), 6);
  });

  void it('reverts when the faucet is pointed at something that cannot receive it', async () => {
    const { usd, alice, registry } = await setup();
    await assert.rejects(usd.write.faucetAndCall([registry.address, USD, '0x'], { account: alice.account }));
    await assert.rejects(usd.write.faucetAndCall([alice.account.address, USD, '0x'], { account: alice.account }));
  });

  void it('keeps a balance unreadable to everyone but its holder', async () => {
    const { usd, cash, alice, stranger, at, decrypt } = await setup();
    await usd.write.faucetAndCall([cash.address, 500n * USD, '0x'], { account: alice.account });
    const balance = await cash.read.confidentialBalanceOf([at(alice)]);
    await assert.rejects(decrypt(balance, cash.address, stranger));
  });

  void it('sends encrypted cash, and sends nothing when the balance is too small', async () => {
    const { usd, cash, alice, bob, at, encrypt, decrypt } = await setup();
    await usd.write.faucetAndCall([cash.address, 500n * USD, '0x'], { account: alice.account });
    const balance = async (who: typeof alice) => decrypt(await cash.read.confidentialBalanceOf([at(who)]), cash.address, who);
    await cash.write.confidentialTransfer([at(bob), ...(await encrypt(120n * USD, cash.address, alice))], { account: alice.account });
    assert.deepEqual([await balance(alice), await balance(bob)], [380n * USD, 120n * USD]);
    await cash.write.confidentialTransfer([at(bob), ...(await encrypt(381n * USD, cash.address, alice))], { account: alice.account });
    assert.deepEqual([await balance(alice), await balance(bob)], [380n * USD, 120n * USD]);
  });

  void it('turns encrypted cash back into test dollars', async () => {
    const { usd, cash, alice, at, encrypt, fhevm, viem } = await setup();
    await usd.write.faucetAndCall([cash.address, 500n * USD, '0x'], { account: alice.account });
    await cash.write.unwrap([at(alice), at(alice), ...(await encrypt(200n * USD, cash.address, alice))], { account: alice.account });
    const [event] = await cash.getEvents.UnwrapRequested();
    const id = event.args.unwrapRequestId!;
    const { clearValue, checkSignaturesArgs } = await fhevm.helpers.decryptPublicUint64WithSignatures({ euint64: id });
    assert.equal(clearValue, 200n * USD);
    await assert.rejects(cash.write.finalizeUnwrap([id, clearValue + 1n, checkSignaturesArgs.decryptionProof]));
    await cash.write.finalizeUnwrap([id, clearValue, checkSignaturesArgs.decryptionProof]);
    assert.equal(await usd.read.balanceOf([at(alice)]), 200n * USD);
    await viem.assertions.revertWithCustomError(cash.write.finalizeUnwrap([id, clearValue, checkSignaturesArgs.decryptionProof]), cash, 'InvalidUnwrapRequest');
  });

  void it('lets the accountant read cash while they are set, and no new balance after that', async () => {
    const { usd, cash, alice, accountant, at, encrypt, decrypt, bob } = await setup();
    const as = { account: alice.account };
    await usd.write.faucetAndCall([cash.address, 500n * USD, '0x'], as);
    await cash.write.setObserver([at(alice), at(accountant)], as);
    const shared = await cash.read.confidentialBalanceOf([at(alice)]);
    assert.equal(await decrypt(shared, cash.address, accountant), 500n * USD);

    await cash.write.setObserver([at(alice), zeroAddress], as);
    await cash.write.confidentialTransfer([at(bob), ...(await encrypt(1n * USD, cash.address, alice))], as);
    const later = await cash.read.confidentialBalanceOf([at(alice)]);
    await assert.rejects(decrypt(later, cash.address, accountant));
    // Access that was already given is permanent, which is what the app and the PRD say.
    assert.equal(await decrypt(shared, cash.address, accountant), 500n * USD);
  });
});
