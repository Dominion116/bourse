import type { Amount } from './types';

const ONE = 1_000_000n;

export const toAmount = (n: number): Amount => BigInt(Math.round(n * 1e6));
export const toNumber = (a: Amount) => Number(a) / 1e6;
export const worth = (units: Amount, price: Amount): Amount => (units * price) / ONE;
export const formatUsd = (a: Amount) => toNumber(a).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const formatUnits = (a: Amount) => toNumber(a).toLocaleString('en-US', { maximumFractionDigits: 6 });

/** Reads what a person typed. Returns null when it is not a positive amount with at most two decimals. */
export function parseUsd(text: string): Amount | null {
  const clean = text.replace(/[$,\s]/g, '');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, cents = ''] = clean.split('.');
  const amount = BigInt(whole) * ONE + BigInt(cents.padEnd(6, '0'));
  return amount > 0n ? amount : null;
}
