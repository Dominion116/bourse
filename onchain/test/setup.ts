import { network } from 'hardhat';
import { getAddress, type Address, type Hex } from 'viem';

export const USD = 1_000_000n; // 6 decimals
export const SHARES = 1_000_000n; // encrypted shares, 6 decimals
export const STOCK = 10n ** 18n; // the public stock token, 18 decimals
export const DAY = 86_400;
export const WINDOW = 180; // how long a batch stays open, in seconds
export const NOBODY = '0x0000000000000000000000000000000000000000';
export const PRICE = { nvda: 182_400_000n, tsla: 341_200_000n, fund: 1_030_000n };

/** Deploys every contract the way the deploy script will: owner, keeper, attester and some investors. */
export async function setup() {
  const connection = await network.create();
  const { viem, fhevm, networkHelpers } = connection;
  const [owner, keeper, attester, alice, bob, carol, accountant, stranger] = await viem.getWalletClients();
  const at = (w: typeof owner) => getAddress(w.account.address);

  const usd = await viem.deployContract('MockUSD', [at(owner)]);
  const history = await viem.deployContract('AccountHistory', [at(owner)]);
  const cash = await viem.deployContract('ConfidentialUSD', [usd.address, history.address, '']);
  const registry = await viem.deployContract('IdentityRegistry', [at(owner), at(attester)]);
  const board = await viem.deployContract('PriceBoard', [at(owner), at(keeper)]);
  const venue = await viem.deployContract('OracleVenue', [at(owner), usd.address, board.address, 10]);
  const nvda = await viem.deployContract('MockStock', ['NVIDIA (testnet mock)', 'NVDAon', venue.address]);
  const tsla = await viem.deployContract('MockStock', ['Tesla (testnet mock)', 'TSLAon', venue.address]);
  const fund = await viem.deployContract('MockStock', ['US Treasury bills (testnet mock)', 'TBILL', venue.address]);
  const vault = await viem.deployContract('PlanVault', [at(owner), cash.address]);
  const limits = await viem.deployContract('LimitOrders', [at(owner), cash.address, board.address]);
  for (const writer of [cash, vault]) await history.write.addWriter([writer.address]);

  /** Deploys the encrypted shares of a stock and the two batchers that trade them. */
  const openMarket = async (stock: typeof nvda, name: string) => {
    const token = await viem.deployContract('BourseAsset', [at(owner), stock.address, cash.address, registry.address, `Confidential ${name} (testnet mock)`, `c${name}`, '']);
    const buy = await viem.deployContract('BuyBatcher', [cash.address, token.address, venue.address, vault.address, BigInt(WINDOW)]);
    const sell = await viem.deployContract('SellBatcher', [token.address, cash.address, venue.address, BigInt(WINDOW)]);
    for (const contract of [buy, sell]) await registry.write.setSystemContract([contract.address, true]);
    for (const writer of [token, buy, sell]) await history.write.addWriter([writer.address]);
    await vault.write.addBatcher([buy.address]);
    for (const contract of [buy, sell]) await limits.write.addBatcher([contract.address]);
    return { asset: token, buy, sell };
  };
  const { asset, buy, sell } = await openMarket(nvda, 'NVDAon');
  await board.write.list([nvda.address, PRICE.nvda, 0]);
  await board.write.list([tsla.address, PRICE.tsla, 0]);
  await board.write.list([fund.address, PRICE.fund, 400]);
  await usd.write.mint([venue.address, 1_000_000n * USD]);

  const now = async () => BigInt(await networkHelpers.time.latest());
  const attest = async (account: Address, expiry: bigint, signer = attester, contract: Address = registry.address) =>
    signer.signTypedData({
      domain: { name: 'Bourse IdentityRegistry', version: '1', chainId: await (await viem.getPublicClient()).getChainId(), verifyingContract: contract },
      types: { Attestation: [{ name: 'account', type: 'address' }, { name: 'expiry', type: 'uint64' }] },
      primaryType: 'Attestation',
      message: { account, expiry },
    });
  const verify = async (account: Address, days = 365) => {
    const expiry = (await now()) + BigInt(days * DAY);
    await registry.write.submit([account, expiry, await attest(account, expiry)]);
    return expiry;
  };

  /** Encrypts an amount that only `contract` can use, and only when `user` sends it. */
  const encrypt = async (value: bigint, contract: Address, user: typeof owner) => {
    const { externalEuint64, inputProof } = await fhevm.helpers.encryptUint64({ value, contractAddress: contract, userAddress: at(user) });
    return [externalEuint64, inputProof] as const;
  };
  /** Decrypts as `user`, which fails unless the contract gave that user access. */
  const decrypt = (euint64: Hex, contract: Address, user: typeof owner) =>
    fhevm.helpers.decryptUint64({ euint64, contractAddress: contract, userAddress: at(user) });

  /** Buys NVDAon at the venue and wraps it, so `user` holds encrypted shares. Returns the encrypted amount. */
  const giveShares = async (user: typeof owner, dollars: bigint, token = asset, stock = nvda) => {
    await usd.write.mint([at(user), dollars]);
    await usd.write.approve([venue.address, dollars], { account: user.account });
    await venue.write.buy([stock.address, dollars, 0n, at(user)], { account: user.account });
    const amount = await stock.read.balanceOf([at(user)]);
    await stock.write.approve([token.address, amount], { account: user.account });
    await token.write.wrap([at(user), amount], { account: user.account });
    return amount / 10n ** 12n;
  };

  /** Adds encrypted cash to `user` without the faucet's limits. */
  const giveCash = async (user: typeof owner, dollars: bigint) => {
    await usd.write.mint([at(user), dollars]);
    await usd.write.transferAndCall([cash.address, dollars], { account: user.account });
  };
  const cashOf = async (user: typeof owner) => decrypt(await cash.read.confidentialBalanceOf([at(user)]), cash.address, user);
  const sharesOf = async (user: typeof owner, token = asset) => decrypt(await token.read.confidentialBalanceOf([at(user)]), token.address, user);
  const as = (user: typeof owner) => ({ account: user.account });

  /** Sends an encrypted order to a batcher. */
  const order = async (user: typeof owner, amount: bigint, batcher: Address = buy.address, token: Address = cash.address, data: Hex = '0x') =>
    asset.write.confidentialTransferAndCall([batcher, ...(await encrypt(amount, token, user)), data], { account: user.account, address: token } as never);
  /** Makes the relayer's proof for a closed batch, which anyone can do. */
  const proofFor = async (batcher: Pick<typeof buy, 'read'>, batchId: bigint) => {
    const { clearValue, checkSignaturesArgs } = await fhevm.helpers.decryptPublicUint64WithSignatures({ euint64: await batcher.read.unwrapRequestId([batchId]) });
    return [batchId, clearValue, checkSignaturesArgs.decryptionProof] as const;
  };
  /** Closes the current batch and trades it. Returns its id. */
  const settle = async (batcher: typeof buy | typeof sell) => {
    const b = batcher as typeof buy, id = await b.read.currentBatchId();
    await b.write.dispatchBatch();
    await b.write.dispatchBatchCallback([...(await proofFor(b, id))]);
    return id;
  };
  /** Declares a dividend, in dollars per share with 6 decimals. */
  const declare = async (dollarsPerShare: bigint, token = asset) => {
    const cost = ((await token.read.inferredTotalSupply()) * dollarsPerShare + SHARES - 1n) / SHARES;
    await usd.write.mint([at(owner), cost]);
    await usd.write.approve([token.address, cost]);
    await token.write.declareDividend([dollarsPerShare]);
    return cost;
  };

  return {
    vault, limits, buy, sell, openMarket, giveCash, cashOf, sharesOf, as, order, proofFor, settle, declare,
    ...connection, owner, keeper, attester, alice, bob, carol, accountant, stranger, at,
    usd, cash, history, registry, board, venue, nvda, tsla, fund, asset, now, attest, verify, encrypt, decrypt, giveShares,
  };
}
