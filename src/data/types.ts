/**
 * The one interface every screen talks to. The preview fills it with example data.
 * The chain version (Privy, Zama SDK, viem) will implement the same methods.
 */

/** Money, shares and prices, as whole numbers with 6 decimals, like the encrypted amounts onchain. */
export type Amount = bigint;

export type Session = { address: string; method: 'email' | 'wallet'; email?: string };
export type Account = { session: Session | null; verified: boolean; onboarded: boolean };
export type Identity = { name: string; country: string; birthDate: string };

export type Holding = { symbol: string; units: Amount };
export type HistoryPoint = { date: string; value: Amount };
export type Portfolio = {
  cash: Amount;
  holdings: Holding[];
  dividends: { owed: Amount; received: Amount };
  /** The daily worth of the shares, oldest first. Cash is not included. */
  history: HistoryPoint[];
};
/** Prices are public, so they are read separately from the encrypted portfolio. */
export type Quote = { price: Amount; change: number };

export type FundingStep = 'sending' | 'encrypting' | 'gas';

export interface BourseData {
  /** True while the numbers are examples and nothing reaches a blockchain. */
  readonly preview: boolean;
  /** The most test money one request can add. */
  readonly fundingLimit: Amount;

  getAccount(): Account;
  subscribe(onChange: () => void): () => void;

  sendCode(email: string): Promise<void>;
  confirmCode(email: string, code: string): Promise<void>;
  connectWallet(): Promise<void>;
  signOut(): Promise<void>;

  verifyIdentity(identity: Identity): Promise<void>;
  addMoney(amount: Amount, onStep: (step: FundingStep) => void): Promise<void>;
  finishOnboarding(): Promise<void>;

  getQuotes(): Promise<Record<string, Quote>>;
  decryptPortfolio(): Promise<Portfolio>;
  claimDividends(): Promise<Amount>;

  /** Only the preview has this. It fills an empty account so that people can see a full one. */
  loadExample?(): Promise<void>;
}

/** An error whose message can be shown to the reader as it is. */
export class DataError extends Error {}
