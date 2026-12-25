import { network } from 'hardhat';
import { getAddress, type Address, type Hex } from 'viem';

export const USD = 1_000_000n; // 6 decimals
export const SHARES = 1_000_000n; // encrypted shares, 6 decimals
export const STOCK = 10n ** 18n; // the public stock token, 18 decimals
export const DAY = 86_400;
export const PRICE = { nvda: 182_400_000n, tsla: 341_200_000n, fund: 1_030_000n };

/** Deploys the whole phase 3 set the way the deploy script will: owner, keeper, attester and some investors. */
export async function setup() {
  const connection = await network.create();
  const { viem, fhevm, networkHelpers } = connection;
  const [owner, keeper, attester, alice, bob, carol, accountant, stranger] = await viem.getWalletClients();
  const at = (w: typeof owner) => getAddress(w.account.address);

  const usd = await viem.deployContract('MockUSD', [at(owner)]);
  const cash = await viem.deployContract('ConfidentialUSD', [usd.address, '']);
  const registry = await viem.deployContract('IdentityRegistry', [at(owner), at(attester)]);
  const board = await viem.deployContract('PriceBoard', [at(owner), at(keeper)]);
  const venue = await viem.deployContract('OracleVenue', [at(owner), usd.address, board.address, 10]);
  const nvda = await viem.deployContract('MockStock', ['NVIDIA (testnet mock)', 'NVDAon', venue.address]);
  const tsla = await viem.deployContract('MockStock', ['Tesla (testnet mock)', 'TSLAon', venue.address]);
  const fund = await viem.deployContract('MockStock', ['US Treasury bills (testnet mock)', 'TBILL', venue.address]);
  const asset = await viem.deployContract('BourseAsset', [nvda.address, registry.address, 'Confidential NVIDIA (testnet mock)', 'cNVDAon', '']);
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

  return {
    ...connection, owner, keeper, attester, alice, bob, carol, accountant, stranger, at,
    usd, cash, registry, board, venue, nvda, tsla, fund, asset, now, attest, verify, encrypt, decrypt, giveShares,
  };
}
