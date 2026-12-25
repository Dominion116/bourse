/** Walks three new investors through everything Bourse does, and checks every balance along the way. */
import assert from 'node:assert/strict';
import { encodeAbiParameters, type Address, type Hex } from 'viem';
import { abis } from '../abi.ts';
import { send, type Chain, type Fhe, type Wallet } from './chain.ts';
import type { Addresses, MarketSymbol } from './deployment.ts';
import { settleBatch } from './keeper.ts';

export type RoundOptions = {
  chain: Chain; fhe: Fhe; addresses: Addresses; owner: Wallet; investors: [Wallet, Wallet, Wallet]; accountant: Wallet; symbol: MarketSymbol;
  /** Gets a signed identity statement for an address, and tBNB if it needs any. */
  attest(account: Address): Promise<{ expiry: bigint; signature: Hex }>;
  log(text: string): void;
};
const USD = 10n ** 6n;

export async function runRound({ chain, fhe, addresses, owner, investors, accountant, symbol, attest, log }: RoundOptions) {
  const { client } = chain, { usd, cash, registry, board, vault } = addresses;
  const market = addresses.markets.find((m) => m.symbol === symbol)!;
  const [first] = investors, at = (w: Wallet) => w.account.address;
  const step = async (what: string, work: () => Promise<unknown>) => { const started = Date.now(); await work(); log(`${what} (${((Date.now() - started) / 1000).toFixed(1)}s)`); };
  const cashOf = async (w: Wallet) => fhe.decrypt(await client.readContract({ address: cash, abi: abis.ConfidentialUSD, functionName: 'confidentialBalanceOf', args: [at(w)] }), cash, w);
  const sharesOf = async (w: Wallet, reader = w) => fhe.decrypt(await client.readContract({ address: market.asset, abi: abis.BourseAsset, functionName: 'confidentialBalanceOf', args: [at(w)] }), market.asset, reader);
  const order = async (w: Wallet, token: Address, batcher: Address, amount: bigint) => {
    const batchId = await client.readContract({ address: batcher, abi: abis.BuyBatcher, functionName: 'currentBatchId' });
    const { handles, proof } = await fhe.encrypt([amount], token, at(w));
    await send(chain, w, { address: token, abi: abis.ConfidentialUSD, functionName: 'confidentialTransferAndCall', args: [batcher, handles[0], proof, encodeAbiParameters([{ type: 'uint256' }], [batchId])] });
    return batchId;
  };
  const settle = async (batcher: Address, id: bigint) => { await send(chain, first, { address: batcher, abi: abis.BuyBatcher, functionName: 'dispatchBatch' }); await settleBatch(chain, first, fhe, batcher, id); };
  const claim = (batcher: Address, id: bigint) => Promise.all(investors.map((w) => send(chain, w, { address: batcher, abi: abis.BuyBatcher, functionName: 'claim', args: [id, at(w)] })));
  const near = (got: bigint, fair: bigint, what: string) => assert.ok(fair - got >= -1n && fair - got <= 4n, `${what}: got ${got}, expected about ${fair}`);
  const priceNow = () => client.readContract({ address: board, abi: abis.PriceBoard, functionName: 'priceOf', args: [market.stock] });

  await step('Identity checks are recorded', () => Promise.all(investors.map(async (w) => {
    const { expiry, signature } = await attest(at(w));
    await send(chain, w, { address: registry, abi: abis.IdentityRegistry, functionName: 'submit', args: [at(w), expiry, signature] });
  })));
  await step('Everyone adds $500 of encrypted cash', async () => {
    await Promise.all(investors.map((w) => send(chain, w, { address: usd, abi: abis.MockUSD, functionName: 'faucetAndCall', args: [cash, 500n * USD, '0x'] })));
    assert.equal(await cashOf(first), 500n * USD);
  });
  await step('The first investor names an accountant', () => send(chain, first, { address: market.asset, abi: abis.BourseAsset, functionName: 'setObserver', args: [at(first), at(accountant)] }));

  const spend = [200n * USD, 125_500_000n, 60n * USD];
  let price = 0n, bought = 0n;
  await step('A buy batch of three settles and is claimed', async () => {
    let id = 0n;
    for (const [i, w] of investors.entries()) id = await order(w, cash, market.buy, spend[i]);
    price = await priceNow();
    await settle(market.buy, id);
    await claim(market.buy, id);
    bought = await sharesOf(first);
    near(bought, (spend[0] * 10_000n * USD) / (price * 10_010n), 'shares');
    assert.equal(await cashOf(first), 500n * USD - spend[0]);
  });
  await step('The accountant reads the same balance', async () => assert.equal(await sharesOf(first, accountant), bought));

  const rate = 250_000n; // $0.25 a share
  await step('A dividend is declared and claimed', async () => {
    const wrapped = await client.readContract({ address: market.asset, abi: abis.BourseAsset, functionName: 'inferredTotalSupply' });
    const cost = (wrapped * rate) / USD + 1n;
    await send(chain, owner, { address: usd, abi: abis.MockUSD, functionName: 'mint', args: [at(owner), cost] });
    await send(chain, owner, { address: usd, abi: abis.MockUSD, functionName: 'approve', args: [market.asset, cost] });
    await send(chain, owner, { address: market.asset, abi: abis.BourseAsset, functionName: 'declareDividend', args: [rate] });
    const before = await cashOf(first);
    await send(chain, first, { address: market.asset, abi: abis.BourseAsset, functionName: 'claimDividends' });
    near((await cashOf(first)) - before, (bought * rate) / USD, 'dividend');
  });

  await step('A sell batch of three settles and is claimed', async () => {
    const amount = 100_000n; // a tenth of a share
    let id = 0n;
    for (const w of investors) id = await order(w, market.asset, market.sell, amount);
    const before = await cashOf(first);
    price = await priceNow();
    await settle(market.sell, id);
    await claim(market.sell, id);
    near((await cashOf(first)) - before, (amount * price * 9_990n) / (10_000n * USD), 'sale');
    assert.equal(await sharesOf(first), bought - amount);
  });

  await step('A plan is created, runs once and returns its budget', async () => {
    const before = await cashOf(first);
    await send(chain, first, { address: cash, abi: abis.ConfidentialUSD, functionName: 'setOperator', args: [vault, 2 ** 40] });
    const { handles, proof } = await fhe.encrypt([10n * USD, 30n * USD], vault, at(first));
    await send(chain, first, { address: vault, abi: abis.PlanVault, functionName: 'createPlan', args: [market.buy, 0, handles[0], handles[1], proof] });
    const id = (await client.readContract({ address: vault, abi: abis.PlanVault, functionName: 'plansOf', args: [at(first)] })).at(-1)!;
    await send(chain, owner, { address: vault, abi: abis.PlanVault, functionName: 'run', args: [id] });
    const { remaining } = await client.readContract({ address: vault, abi: abis.PlanVault, functionName: 'getPlan', args: [id] });
    assert.equal(await fhe.decrypt(remaining, vault, first), 20n * USD);
    await send(chain, first, { address: vault, abi: abis.PlanVault, functionName: 'endPlan', args: [id] });
    assert.equal(await cashOf(first), before - 10n * USD);
  });
  log("Every flow works. The plan's $10 order is waiting in a buy batch for the keeper to settle.");
}
