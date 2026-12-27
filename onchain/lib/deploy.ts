/** Deploys Bourse and connects its contracts. Every step checks what is already done, so it can be run again after a failure. */
import type { Abi, Address, Hex } from 'viem';
import { abis } from '../abi.ts';
import { send, sendValue, settled, type Chain, type Wallet } from './chain.ts';
import { addressesOf, DIVIDENDS, FUND_PRICE, markets, WINDOW, type Addresses, type Deployment } from './deployment.ts';
import type { Prices } from './prices.ts';

export type Roles = { keeper: Address; attester: Address; gas: Address };
export type DeployOptions = {
  chain: Chain; owner: Wallet; roles: Roles; prices: Prices; deployment: Deployment;
  artifact(name: string): Promise<{ abi: Abi; bytecode: Hex }>;
  /** Called after every contract, so that nothing is deployed twice. */
  save(deployment: Deployment): Promise<void> | void;
  log(text: string): void;
  /** tBNB for the gas drip, the keeper and the drip's operator. */
  funding: { drip: bigint; keeper: bigint; gas: bigint };
};
/** Test dollars for the venue, which pays sellers, and for the issuer, which pays dividends. */
const RESERVE = 10_000_000n * 10n ** 6n;

export async function deployBourse(options: DeployOptions): Promise<Addresses> {
  const { chain, owner, roles, prices, deployment, artifact, save, log, funding } = options, { client } = chain;
  const me = owner.account.address;
  for (const { symbol, yieldBps } of markets) if (!yieldBps && !prices[symbol]) throw new Error(`There is no price for ${symbol}, so nothing was deployed.`);

  const deploy = async (key: string, contract: string, args: unknown[]): Promise<Address> => {
    const known = deployment.entries[key];
    if (known) {
      if (!(await client.getCode({ address: known.address }))) throw new Error(`${key} is in the deployment file, but there is nothing at ${known.address}.`);
      return known.address;
    }
    const receipt = await settled(chain, await owner.deployContract({ ...(await artifact(contract)), args, account: owner.account, chain: owner.chain ?? null }));
    const address = receipt.contractAddress!;
    if (!deployment.startBlock) deployment.startBlock = Number(receipt.blockNumber);
    deployment.entries[key] = { contract, address, args: args.map((a) => (typeof a === 'number' ? a : String(a))) };
    await save(deployment);
    log(`${key} is at ${address}`);
    return address;
  };

  const usd = await deploy('MockUSD', 'MockUSD', [me]);
  const history = await deploy('AccountHistory', 'AccountHistory', [me]);
  const cash = await deploy('ConfidentialUSD', 'ConfidentialUSD', [usd, history, '']);
  const registry = await deploy('IdentityRegistry', 'IdentityRegistry', [me, roles.attester]);
  const board = await deploy('PriceBoard', 'PriceBoard', [me, roles.keeper]);
  const venue = await deploy('OracleVenue', 'OracleVenue', [me, usd, board, 10]);
  const vault = await deploy('PlanVault', 'PlanVault', [me, cash]);
  const limits = await deploy('LimitOrders', 'LimitOrders', [me, cash, board]);
  const issuer = await deploy('TestIssuer', 'TestIssuer', [me, usd]);
  const drip = await deploy('GasDrip', 'GasDrip', [me, roles.gas]);
  for (const { symbol, name } of markets) {
    const stock = await deploy(`${symbol}.stock`, 'MockStock', [`${name} (testnet mock)`, symbol, venue]);
    const asset = await deploy(`${symbol}.asset`, 'BourseAsset', [issuer, stock, cash, registry, `Confidential ${name} (testnet mock)`, `c${symbol}`, '']);
    await deploy(`${symbol}.buy`, 'BuyBatcher', [cash, asset, venue, vault, WINDOW]);
    await deploy(`${symbol}.sell`, 'SellBatcher', [asset, cash, venue, WINDOW]);
  }

  /* ---------- Connections ---------- */
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const read = client.readContract;
  if (!same(await read({ address: registry, abi: abis.IdentityRegistry, functionName: 'attester' }), roles.attester)) { await send(chain, owner, { address: registry, abi: abis.IdentityRegistry, functionName: 'setAttester', args: [roles.attester] }); log('The attester was changed.'); }
  if (!same(await read({ address: board, abi: abis.PriceBoard, functionName: 'keeper' }), roles.keeper)) { await send(chain, owner, { address: board, abi: abis.PriceBoard, functionName: 'setKeeper', args: [roles.keeper] }); log('The keeper was changed.'); }
  if (!same(await read({ address: drip, abi: abis.GasDrip, functionName: 'operator' }), roles.gas)) { await send(chain, owner, { address: drip, abi: abis.GasDrip, functionName: 'setOperator', args: [roles.gas] }); log("The gas drip's operator was changed."); }

  const addresses = addressesOf(deployment);
  for (const writer of [cash, vault, ...addresses.markets.flatMap((m) => [m.asset, m.buy, m.sell])])
    if (!(await read({ address: history, abi: abis.AccountHistory, functionName: 'isWriter', args: [writer] }))) await send(chain, owner, { address: history, abi: abis.AccountHistory, functionName: 'addWriter', args: [writer] });
  for (const [i, m] of addresses.markets.entries()) {
    const { yieldBps } = markets[i];
    const isListed = await read({ address: board, abi: abis.PriceBoard, functionName: 'latest', args: [m.stock] }).then(() => true, () => false);
    if (!isListed) { await send(chain, owner, { address: board, abi: abis.PriceBoard, functionName: 'list', args: [m.stock, yieldBps ? FUND_PRICE : prices[m.symbol]!, yieldBps] }); log(`${m.symbol} is listed.`); }
    for (const batcher of [m.buy, m.sell]) {
      if (!(await read({ address: registry, abi: abis.IdentityRegistry, functionName: 'isSystemContract', args: [batcher] }))) await send(chain, owner, { address: registry, abi: abis.IdentityRegistry, functionName: 'setSystemContract', args: [batcher, true] });
      if (!(await read({ address: limits, abi: abis.LimitOrders, functionName: 'isBatcher', args: [batcher] }))) await send(chain, owner, { address: limits, abi: abis.LimitOrders, functionName: 'addBatcher', args: [batcher] });
    }
    const rate = DIVIDENDS[m.symbol] ?? 0n;
    if ((await read({ address: issuer, abi: abis.TestIssuer, functionName: 'rateOf', args: [m.asset] })) !== rate) await send(chain, owner, { address: issuer, abi: abis.TestIssuer, functionName: 'setRate', args: [m.asset, rate] });
    if (!(await read({ address: vault, abi: abis.PlanVault, functionName: 'isBatcher', args: [m.buy] }))) await send(chain, owner, { address: vault, abi: abis.PlanVault, functionName: 'addBatcher', args: [m.buy] });
  }

  /* ---------- Money ---------- */
  for (const [name, to] of [['venue', venue], ['issuer', issuer]] as const) {
    const reserve = await read({ address: usd, abi: abis.MockUSD, functionName: 'balanceOf', args: [to] });
    if (reserve < RESERVE / 2n) { await send(chain, owner, { address: usd, abi: abis.MockUSD, functionName: 'mint', args: [to, RESERVE - reserve] }); log(`The ${name}'s reserve is filled.`); }
  }
  for (const [name, to, target] of [['gas drip', drip, funding.drip], ['keeper', roles.keeper, funding.keeper], ["gas drip's operator", roles.gas, funding.gas]] as const) {
    const has = await client.getBalance({ address: to });
    if (has < target / 2n) { await sendValue(chain, owner, to, target - has); log(`The ${name} has tBNB.`); }
  }
  return addresses;
}
