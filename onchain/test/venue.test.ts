import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DAY, PRICE, setup, STOCK, USD } from './setup.js';

void describe('PriceBoard', () => {
  void it('takes prices from the keeper alone', async () => {
    const { board, nvda, tsla, keeper, owner, viem } = await setup();
    await viem.assertions.revertWithCustomError(board.write.setPrices([[nvda.address], [1n]], { account: owner.account }), board, 'OnlyKeeper');
    await board.write.setPrices([[nvda.address, tsla.address], [190_000_000n, 330_000_000n]], { account: keeper.account });
    assert.equal(await board.read.priceOf([nvda.address]), 190_000_000n);
    assert.equal(await board.read.priceOf([tsla.address]), 330_000_000n);
  });

  void it('refuses a bad keeper update', async () => {
    const { board, nvda, fund, keeper, usd, viem } = await setup();
    const as = { account: keeper.account };
    const refuse = (assets: `0x${string}`[], prices: bigint[], error: 'MoveTooLarge' | 'InvalidPrice' | 'LengthMismatch' | 'PricedByYield' | 'NotListed') =>
      viem.assertions.revertWithCustomError(board.write.setPrices([assets, prices], as), board, error);
    const most = (PRICE.nvda * 12n) / 10n, least = (PRICE.nvda * 8n) / 10n;
    await refuse([nvda.address], [most + 1n], 'MoveTooLarge');
    await refuse([nvda.address], [least - 1n], 'MoveTooLarge');
    await refuse([nvda.address], [0n], 'InvalidPrice');
    await refuse([nvda.address], [], 'LengthMismatch');
    await refuse([fund.address], [PRICE.fund], 'PricedByYield');
    await refuse([usd.address], [USD], 'NotListed');
    await board.write.setPrices([[nvda.address], [most]], as);
  });

  void it('stops trading on an old price but still shows it', async () => {
    const { board, nvda, keeper, networkHelpers, viem } = await setup();
    await networkHelpers.time.increase(DAY + 60);
    await viem.assertions.revertWithCustomError(board.read.priceOf([nvda.address]), board, 'StalePrice');
    assert.equal((await board.read.latest([nvda.address]))[0], PRICE.nvda);
    await board.write.setPrices([[nvda.address], [PRICE.nvda]], { account: keeper.account });
    assert.equal(await board.read.priceOf([nvda.address]), PRICE.nvda);
  });

  void it("raises the fund's price each day without the keeper", async () => {
    const { board, fund, networkHelpers } = await setup();
    const [, listedAt] = await board.read.latest([fund.address]);
    await networkHelpers.time.increaseTo(listedAt + BigInt(DAY) - 1n);
    assert.equal(await board.read.priceOf([fund.address]), PRICE.fund);
    await networkHelpers.time.increaseTo(listedAt + BigInt(DAY));
    assert.equal(await board.read.priceOf([fund.address]), PRICE.fund + 112n); // 1.03 × 4% ÷ 365
    await networkHelpers.time.increaseTo(listedAt + BigInt(365 * DAY));
    assert.equal(await board.read.priceOf([fund.address]), (PRICE.fund * 104n) / 100n);
  });

  void it('gives its settings to the owner alone', async () => {
    const { board, nvda, keeper, alice, at, viem } = await setup();
    const as = { account: keeper.account };
    for (const call of [() => board.write.list([nvda.address, 1n, 0], as), () => board.write.setKeeper([at(alice)], as), () => board.write.setMaxAge([1n], as)])
      await viem.assertions.revertWithCustomError(call(), board, 'OwnableUnauthorizedAccount');
    await viem.assertions.revertWithCustomError(board.write.list([nvda.address, 0n, 0]), board, 'InvalidPrice');
    await viem.assertions.revertWithCustomError(board.write.setMaxAge([0n]), board, 'InvalidMaxAge');
    await board.write.setMaxAge([1n]);
    assert.equal(await board.read.maxAge(), 1n);
    await board.write.setKeeper([at(alice)]);
    await viem.assertions.revertWithCustomError(board.write.setPrices([[], []], as), board, 'OnlyKeeper');
  });
});

void describe('OracleVenue and MockStock', () => {
  void it('buys and sells at the board price plus and minus the spread', async () => {
    const { usd, venue, nvda, alice, at } = await setup();
    const as = { account: alice.account }, dollars = 1_825_824n * USD / 1_000n; // ten shares at $182.40 + 0.1%
    await usd.write.mint([at(alice), dollars]);
    await usd.write.approve([venue.address, dollars], as);
    await venue.write.buy([nvda.address, dollars, 10n * STOCK, at(alice)], as);
    assert.equal(await nvda.read.balanceOf([at(alice)]), 10n * STOCK);
    assert.equal(await usd.read.balanceOf([at(alice)]), 0n);

    await nvda.write.approve([venue.address, 10n * STOCK], as);
    await venue.write.sell([nvda.address, 10n * STOCK, 0n, at(alice)], as);
    assert.equal(await usd.read.balanceOf([at(alice)]), 1_822_176n * USD / 1_000n); // $182.40 − 0.1%
    assert.equal(await nvda.read.totalSupply(), 0n);
  });

  void it('refuses a trade below the minimum, for nothing, or of an unlisted token', async () => {
    const { usd, venue, board, nvda, alice, at, viem } = await setup();
    const as = { account: alice.account };
    await usd.write.mint([at(alice), 100n * USD]);
    await usd.write.approve([venue.address, 100n * USD], as);
    const quote = await venue.read.quoteBuy([nvda.address, 100n * USD]);
    await viem.assertions.revertWithCustomErrorWithArgs(venue.write.buy([nvda.address, 100n * USD, quote + 1n, at(alice)], as), venue, 'OutputTooSmall', [quote, quote + 1n]);
    await viem.assertions.revertWithCustomError(venue.write.buy([nvda.address, 0n, 0n, at(alice)], as), venue, 'OutputTooSmall');
    await viem.assertions.revertWithCustomError(venue.write.sell([nvda.address, 1n, 0n, at(alice)], as), venue, 'OutputTooSmall');
    await viem.assertions.revertWithCustomError(venue.write.buy([usd.address, USD, 0n, at(alice)], as), board, 'NotListed');
  });

  void it('never pays out more dollars than a round trip put in', async () => {
    const { venue, nvda, tsla, fund } = await setup();
    await venue.write.setSpread([0]);
    for (const stock of [nvda, tsla, fund]) for (const dollars of [1n, 7n, 333_333n, 999_999_999n])
      assert.ok((await venue.read.quoteSell([stock.address, await venue.read.quoteBuy([stock.address, dollars])])) <= dollars);
  });

  void it('caps the spread and gives it to the owner alone', async () => {
    const { venue, alice, viem } = await setup();
    await viem.assertions.revertWithCustomError(venue.write.setSpread([101]), venue, 'SpreadTooLarge');
    await viem.assertions.revertWithCustomError(venue.write.setSpread([1], { account: alice.account }), venue, 'OwnableUnauthorizedAccount');
    await venue.write.setSpread([100]);
    assert.equal(await venue.read.spreadBps(), 100);
  });

  void it('lets no one but the venue create or destroy stock', async () => {
    const { nvda, owner, at, viem } = await setup();
    await viem.assertions.revertWithCustomError(nvda.write.mint([at(owner), 1n]), nvda, 'OnlyVenue');
    await viem.assertions.revertWithCustomError(nvda.write.burn([1n]), nvda, 'OnlyVenue');
  });
});
