/** What the keeper does on every visit: updates prices, places the orders of plans that are due, checks limit orders, and settles batches. */
import type { Address } from 'viem';
import { abis } from '../abi.ts';
import { reasonOf, send, type Chain, type Fhe, type Wallet } from './chain.ts';
import { markets, type Addresses } from './deployment.ts';
import type { Prices } from './prices.ts';

export type KeeperOptions = { chain: Chain; keeper: Wallet; fhe: Fhe; addresses: Addresses; prices: Prices; log(text: string): void };
export type KeeperReport = { prices: number; plans: number; limits: number; closed: number; settled: number; problems: string[] };

/** How many recent batches to look at. An older one was settled or canceled long ago. */
const LOOK_BACK = 25n;
const DISPATCHED = 1;
const REFRESH_AFTER = 6n * 3_600n;
const MIN_MOVE_BPS = 10n;
/** A limit order is checked at most this often, in seconds, and only after the price has changed. */
const CHECK_EVERY = 3_600;
/** An order that would be alone in its batch waits longer, because the batch's total would show whether it traded. */
const CHECK_ALONE_EVERY = 6 * 3_600;

export async function keep({ chain, keeper, fhe, addresses, prices, log }: KeeperOptions): Promise<KeeperReport> {
  const { client } = chain, report: KeeperReport = { prices: 0, plans: 0, limits: 0, closed: 0, settled: 0, problems: [] };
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

  /* ---------- Limit orders, all of one batch together, so that they hide each other ---------- */
  await attempt('Limit orders', async () => {
    const at = { address: addresses.limits, abi: abis.LimitOrders } as const;
    const count = await client.readContract({ ...at, functionName: 'orderCount' });
    const orders = await Promise.all(Array.from({ length: Number(count) }, async (_, i) => ({ id: BigInt(i), ...(await client.readContract({ ...at, functionName: 'getOrder', args: [BigInt(i)] })) })));
    const open = orders.filter((o) => !o.ended && o.expiry > now);
    for (const market of addresses.markets) for (const side of ['buy', 'sell'] as const) {
      const batcher = { address: market[side], abi: abis.BuyBatcher } as const, here = open.filter((o) => o.batcher.toLowerCase() === market[side].toLowerCase());
      if (!here.length) continue;
      // Without a fresh price nothing can be compared, and the prices above have already reported why.
      const price = await client.readContract({ address: addresses.board, abi: abis.PriceBoard, functionName: 'priceOf', args: [market.stock] }).catch(() => null);
      if (price === null) continue;
      const due = here.filter((o) => o.checkedPrice !== price && (!o.checkedAt || now >= o.checkedAt + CHECK_EVERY));
      const batch = await client.readContract({ ...batcher, functionName: 'currentBatchId' });
      const [{ investors }, joined] = await Promise.all([
        client.readContract({ ...batcher, functionName: 'batchInfo', args: [batch] }),
        Promise.all(due.map((o) => client.readContract({ ...batcher, functionName: 'hasJoined', args: [batch, o.investor] }))),
      ]);
      const company = investors + new Set(due.filter((_, i) => !joined[i]).map((o) => o.investor)).size >= 2;
      for (const o of due) {
        if (!company && now < (o.checkedAt || o.createdAt) + CHECK_ALONE_EVERY) continue;
        try { await send(chain, keeper, { ...at, functionName: 'check', args: [o.id] }); report.limits++; log(`Checked limit order ${o.id}.`); }
        // The investor can put both of these right, and the order waits until they do.
        catch (error) { const reason = reasonOf(error); if (reason === 'NotVerified' || reason === 'ERC7984UnauthorizedSpender') log(`Limit order ${o.id} waits for its investor (${reason}).`); else report.problems.push(`Limit order ${o.id}: ${reason}`); }
      }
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
