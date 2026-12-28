import type { Amount } from './types';

export const ONE = 1_000_000n;

export const toAmount = (n: number): Amount => BigInt(Math.round(n * 1e6));
export const toNumber = (a: Amount) => Number(a) / 1e6;
export const worth = (units: Amount, price: Amount): Amount => (units * price) / ONE;
export const formatUsd = (a: Amount) => toNumber(a).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const formatUnits = (a: Amount) => toNumber(a).toLocaleString('en-US', { maximumFractionDigits: 6 });
/** Whether a price is good enough for an order that waits for `limit`. */
export const reached = (side: 'buy' | 'sell', limit: Amount, price: Amount) => (side === 'buy' ? price <= limit : price >= limit);
/** Plain digits with no commas, for form fields and spreadsheets. */
export const plain = (a: Amount) => {
  const size = a < 0n ? -a : a;
  const rest = String(size % ONE).padStart(6, '0').replace(/0+$/, '');
  return `${a < 0n ? '-' : ''}${size / ONE}${rest && `.${rest}`}`;
};

/** Reads what a person typed. Returns null when it is not a positive amount with at most `decimals` places. */
export function parseAmount(text: string, decimals = 6): Amount | null {
  const clean = text.replace(/[$,\s]/g, '');
  const [whole, rest = ''] = clean.split('.');
  if (!/^\d{1,9}(\.\d+)?$/.test(clean) || rest.length > decimals) return null;
  const amount = BigInt(whole) * ONE + BigInt(rest.padEnd(6, '0'));
  return amount > 0n ? amount : null;
}
export const parseUsd = (text: string) => parseAmount(text, 2);

/** The symbol of an asset's encrypted token onchain. The fund has a longer name in the app than it has there. */
export const tokenName = (symbol?: string) => (symbol === 'T-bill fund' ? 'cTBILL' : `c${symbol}`);
