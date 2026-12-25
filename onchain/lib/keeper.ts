/** What the keeper does on every visit: updates prices, places the orders of plans that are due, and settles batches. */
import type { Address } from 'viem';
import { abis } from '../abi.ts';
import { reasonOf, send, type Chain, type Fhe, type Wallet } from './chain.ts';
import { markets, type Addresses } from './deployment.ts';
import type { Prices } from './prices.ts';

export type KeeperOptions = { chain: Chain; keeper: Wallet; fhe: Fhe; addresses: Addresses; prices: Prices; log(text: string): void };
export type KeeperReport = { prices: number; plans: number; closed: number; settled: number; problems: string[] };

/** How many recent batches to look at. An older one was settled or canceled long ago. */
const LOOK_BACK = 25n;
const DISPATCHED = 1;
const REFRESH_AFTER = 6n * 3_600n;
const MIN_MOVE_BPS = 10n;

export async function keep({ chain, keeper, fhe, addresses, prices, log }: KeeperOptions): Promise<KeeperReport> {
  const { client } = chain, report: KeeperReport = { prices: 0, plans: 0, closed: 0, settled: 0, problems: [] };
  /** One failure never stops the rest of the visit. */
  const attempt = async (what: string, work: () => Promise<void>) => { try { await work(); } catch (error) { const text = `${what}: ${reasonOf(error)}`; report.problems.push(text); log(`Problem. ${text}`); } };
  const { timestamp: now } = await client.getBlock();

  /* ---------- Prices ---------- */
  await attempt('Prices', async () => {
    const changes: [Address, bigint][] = [];
    for (const { symbol, stock } of addresses.markets) {
      const next = prices[symbol];
      if (!next || markets.find((m) => m.symbol === symbol)!.yieldBps) continue;
      const [price, updatedAt] = await client.readContract({ address: addresses.board, abi: abis.PriceBoard, functionName: 'latest', args: [stock] });
      const moveBps = ((next > price ? next - price : price - next) * 10_000n) / price;
      if (moveBps > 2_000n) report.problems.push(`${symbol} moved ${Number(moveBps) / 100}%, which only the owner can set.`);
      else if (moveBps >= MIN_MOVE_BPS || now - updatedAt > REFRESH_AFTER) changes.push([stock, next]);
    }
    if (!changes.length) return;
    await send(chain, keeper, { address: addresses.board, abi: abis.PriceBoard, functionName: 'setPrices', args: [changes.map(([a]) => a), changes.map(([, p]) => p)] });
    report.prices = changes.length;
    log(`Updated ${changes.length} prices.`);
  });

  /* ---------- Plans, before batches close, so that their orders are included ---------- */
  await attempt('Plans', async () => {
    const count = await client.readContract({ address: addresses.vault, abi: abis.PlanVault, functionName: 'planCount' });
    const ids = Array.from({ length: Number(count) }, (_, i) => BigInt(i));
    const plans = await Promise.all(ids.map((id) => client.readContract({ address: addresses.vault, abi: abis.PlanVault, functionName: 'getPlan', args: [id] })));
    for (const [i, plan] of plans.entries()) {
      if (plan.ended || plan.paused || plan.nextRun > now) continue;
      try { await send(chain, keeper, { address: addresses.vault, abi: abis.PlanVault, functionName: 'run', args: [ids[i]] }); report.plans++; log(`Ran plan ${i}.`); }
      // An investor whose identity check has expired is not a fault. The plan waits for them.
      catch (error) { const reason = reasonOf(error); if (reason === 'NotVerified') log(`Plan ${i} waits for its investor to renew their identity check.`); else report.problems.push(`Plan ${i}: ${reason}`); }
    }
  });

  /* ---------- Batches ---------- */
  for (const market of addresses.markets) for (const side of ['buy', 'sell'] as const) {
    const address = market[side], abi = abis.BuyBatcher, name = `${market.symbol} ${side} batch`;
    await attempt(name, async () => {
      const current = await client.readContract({ address, abi, functionName: 'currentBatchId' });
      const info = await client.readContract({ address, abi, functionName: 'batchInfo', args: [current] });
      let next = current;
      if (info.investors >= 3 || (info.investors > 0 && now >= info.closesAt)) {
        // Someone else may have closed it a moment ago. That is fine, because the batch is then found below.
        await send(chain, keeper, { address, abi, functionName: 'dispatchBatch' }).then(() => { report.closed++; log(`Closed ${name} ${current}.`); }, (error) => { if (reasonOf(error) !== 'BatchNotReady') throw error; });
        next = current + 1n;
      }
      const from = next > LOOK_BACK ? next - LOOK_BACK : 1n;
      const ids = Array.from({ length: Number(next - from) }, (_, i) => from + BigInt(i));
      const states = await Promise.all(ids.map((id) => client.readContract({ address, abi, functionName: 'batchState', args: [id] })));
      for (const [i, id] of ids.entries()) if (states[i] === DISPATCHED) await attempt(`${name} ${id}`, async () => { await settleBatch(chain, keeper, fhe, address, id); report.settled++; log(`Settled ${name} ${id}.`); });
    });
  }
  return report;
}

/** Decrypts the total of a closed batch and trades it. */
export async function settleBatch(chain: Chain, wallet: Wallet, fhe: Pick<Fhe, 'decryptPublic'>, address: Address, id: bigint, onDecrypted?: () => void) {
  const abi = abis.BuyBatcher;
  const { value, proof } = await fhe.decryptPublic(await chain.client.readContract({ address, abi, functionName: 'unwrapRequestId', args: [id] }));
  onDecrypted?.();
  await send(chain, wallet, { address, abi, functionName: 'dispatchBatchCallback', args: [id, value, proof] });
}
