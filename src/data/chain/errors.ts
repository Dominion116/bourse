import { reasonOf } from '../../../onchain/lib/chain.ts';
import { DataError } from '../types';

/** What the contracts' own errors mean for the person who sees them. */
const MEANING: Record<string, string> = {
  BatchMovedOn: 'That batch closed while your order was being prepared, so nothing was sent. Look at the new batch, then try again.',
  BatchNotReady: 'This batch needs three investors or the end of its window before it can settle.',
  StalePrice: 'The last price is too old to trade at, so the batch is waiting for a new one. Your order is safe inside it.',
  NotVerified: 'Your identity check has run out. Reload this page to renew it, and then try again.',
  ERC7984UnauthorizedUseOfEncryptedAmount: 'That amount was prepared for a different account, so nothing was sent. You can try again now.',
  UserRestricted: 'This account has not passed the identity check, so it cannot hold or move shares.',
  AccountRevoked: 'The identity check for this address was withdrawn, so it cannot be renewed here.',
  DailyLimitReached: 'You have reached the limit of $10,000 in test dollars for today. You can add more tomorrow.',
  NothingOwed: 'You have no dividends to claim right now.',
  TooEarly: 'Somebody announced a dividend a moment ago. The next one can come five minutes after it.',
  PlanHasEnded: 'This plan has already ended.',
  OrderIsOver: 'This limit order has already ended.',
  InvalidExpiry: 'The clock on this device seems to be wrong, so the last day could not be set. Correct it, and then try again.',
  ERC7984UnauthorizedSpender: 'Your permission for limit orders has run out, so nothing was sent. Remove this order and create it again.',
  ZeroDeposits: 'There is nothing left to collect from this batch.',
};

/** Walks through an error and everything that caused it. */
function* causes(error: unknown) { for (let e = error as { cause?: unknown } | undefined; e; e = e.cause as typeof e) yield e as { name?: string; code?: number; message?: string; cause?: unknown }; }

/** Turns any failure into a sentence for the screen. `fallback` says what did not happen. */
export function explain(error: unknown, fallback: string): DataError {
  if (error instanceof DataError) return error;
  const chain = [...causes(error)], text = chain.map((e) => e.message ?? '').join(' ');
  if (chain.some((e) => e.code === 4001 || e.name === 'UserRejectedRequestError') || /user rejected|user denied/i.test(text)) return new DataError('You declined the request in your wallet, so nothing was sent.');
  const reason = reasonOf(error);
  if (MEANING[reason]) return new DataError(MEANING[reason]);
  // This names the fault, never an amount or a key. It is here for whoever has to find out what went wrong.
  console.warn(`Bourse: ${reason}`);
  if (/insufficient funds|exceeds the balance of the account/i.test(text)) return new DataError('Your account does not have enough tBNB for the network fee, so nothing was sent.');
  if (chain.some((e) => e.name === 'HttpRequestError' || e.name === 'TimeoutError') || /failed to fetch|networkerror/i.test(text)) return new DataError(`We could not reach BNB Chain. ${fallback}`);
  return new DataError(fallback);
}
