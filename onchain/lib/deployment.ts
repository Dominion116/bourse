/** Which contracts exist and where they are. The deploy script writes the file, and everything else reads it. */
import type { Address } from 'viem';

export const markets = [
  { symbol: 'NVDAon', name: 'NVIDIA', yieldBps: 0, mainnet: '0xa9ee28c80f960b889dfbd1902055218cba016f75', coingecko: 'nvidia-ondo-tokenized-stock' },
  { symbol: 'AAPLon', name: 'Apple', yieldBps: 0, mainnet: '0x390a684ef9cade28a7ad0dfa61ab1eb3842618c4', coingecko: 'apple-ondo-tokenized-stock' },
  { symbol: 'TSLAon', name: 'Tesla', yieldBps: 0, mainnet: '0x2494b603319d4d9f9715c9f4496d9e0364b59d93', coingecko: 'tesla-ondo-tokenized-stock' },
  /** The fund has no market price. It starts at $1.03 and gains 4% a year. */
  { symbol: 'TBILL', name: 'US Treasury bills', yieldBps: 400 },
] as const satisfies readonly { symbol: string; name: string; yieldBps: number; mainnet?: Address; coingecko?: string }[];
export type MarketSymbol = (typeof markets)[number]['symbol'];

/** Test dividends in dollars for one share, with 6 decimals. The other two assets pay none, like the real ones. */
export const DIVIDENDS: Partial<Record<MarketSymbol, bigint>> = { NVDAon: 250_000n, AAPLon: 260_000n };
export const FUND_PRICE = 1_030_000n;
/** How long a batch stays open, in seconds. */
export const WINDOW = 180;

/** `args` are kept so that the source code can be verified later. Large numbers are stored as strings. */
export type Entry = { contract: string; address: Address; args: (string | number)[] };
export type Deployment = { chainId: number; startBlock: number; entries: Record<string, Entry> };

export type Market = { symbol: MarketSymbol; stock: Address; asset: Address; buy: Address; sell: Address };
export type Addresses = { usd: Address; cash: Address; registry: Address; board: Address; venue: Address; vault: Address; limits: Address; drip: Address; history: Address; issuer: Address; markets: Market[] };

/** The addresses in a complete deployment. It throws if one is missing, so a half-finished one is never used. */
export function addressesOf(deployment: Deployment): Addresses {
  const at = (key: string) => {
    const entry = deployment.entries[key];
    if (!entry) throw new Error(`${key} is not deployed on chain ${deployment.chainId} yet.`);
    return entry.address;
  };
  return {
    usd: at('MockUSD'), cash: at('ConfidentialUSD'), registry: at('IdentityRegistry'), board: at('PriceBoard'), venue: at('OracleVenue'), vault: at('PlanVault'), limits: at('LimitOrders'), drip: at('GasDrip'), history: at('AccountHistory'), issuer: at('TestIssuer'),
    markets: markets.map(({ symbol }) => ({ symbol, stock: at(`${symbol}.stock`), asset: at(`${symbol}.asset`), buy: at(`${symbol}.buy`), sell: at(`${symbol}.sell`) })),
  };
}
export function isDeployed(deployment: Deployment): boolean {
  try { addressesOf(deployment); return true; } catch { return false; }
}
