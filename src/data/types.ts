/**
 * The one interface every screen talks to. `preview.ts` fills it with example data, and `chain/` with BNB Chain.
 *
 * Methods that start with `decrypt` read encrypted values, which only the signed-in address can do.
 * Methods that start with `get` read what anybody could read.
 */

/** Money, shares and prices, as whole numbers with 6 decimals, like the encrypted amounts onchain. */
export type Amount = bigint;

export type Session = { address: string; method: 'email' | 'wallet' | 'test'; email?: string };
/** `runsOut` is set during the last 30 days of an identity check, so that it can be renewed in time. */
export type Account = { session: Session | null; verified: boolean; onboarded: boolean; runsOut?: number };
export type Identity = { name: string; country: string; birthDate: string };

export type Holding = { symbol: string; units: Amount };
export type HistoryPoint = { date: string; value: Amount };
export type Portfolio = {
  cash: Amount;
  holdings: Holding[];
  dividends: { owed: Amount; received: Amount; bySymbol: { symbol: string; owed: Amount }[] };
  /** The daily worth of the shares, oldest first. Cash is not included. */
  history: HistoryPoint[];
};
/** Prices are public, so they are read separately from the encrypted portfolio. */
export type Quote = { price: Amount; /** In percent since yesterday. It is null if yesterday's price is not known. */ change: number | null; updatedAt?: number };

export type FundingStep = 'gas' | 'sending' | 'encrypting';

export type Side = 'buy' | 'sell';
/** Everything about a batch is public except what each investor put in. */
export type Batch = {
  id: string; symbol: string; side: Side;
  /** How many investors are in it. This includes you if `joined` is true. */
  investors: number; joined: boolean;
  /** A batch can open with nobody in it. Its time starts with the first order, and is null until then. */
  closesAt: number | null;
  /** A canceled batch could not trade, so everyone can take back what they put in. */
  state: 'open' | 'settling' | 'settled' | 'canceled';
  /** What the whole batch came to, in dollars for a buy and in units for a sale. It is only known after settlement. */
  total?: Amount;
};
export type Order = {
  id: string; batchId: string; symbol: string; side: Side;
  /** Dollars for a buy, units for a sale. */
  amount: Amount;
  placedAt: number;
  /** A waiting order sits in an open batch. A ready order has settled and can be claimed. A canceled one can be taken back. */
  state: 'waiting' | 'ready' | 'canceled' | 'claimed';
  /** Units for a buy, dollars for a sale. It is only known after settlement. */
  fill?: Amount;
  price?: Amount;
  planId?: string;
};
export type OrderStep = 'encrypting' | 'joining';
export type SettleStep = 'closing' | 'decrypting' | 'swapping';
export type TradingRules = { minInvestors: number; windowMs: number; /** The public difference from the board price, where 0.001 means 0.1%. */ spread: number };

export type ActivityKind = 'deposit' | 'buy' | 'sell' | 'dividend' | 'plan-buy' | 'plan-fund' | 'plan-return';
/** One finished event. The three signed amounts say how it changed each balance. */
export type Activity = { id: string; date: number; kind: ActivityKind; symbol?: string; price?: Amount; units: Amount; cash: Amount; budget: Amount };

export type Every = 'week' | 'fortnight' | 'month';
export type Plan = { id: string; symbol: string; every: Every; amount: Amount; remaining: Amount; nextRun: number; paused: boolean };
export type NewPlan = { symbol: string; every: Every; amount: Amount; budget: Amount };

/** An order that waits for a price. The price and the amount are encrypted, and nothing leaves the account until it is placed. */
export type LimitOrder = {
  id: string; symbol: string; side: Side; limit: Amount;
  /** Dollars for a buy, units for a sale. */
  amount: Amount;
  state: 'waiting' | 'placed' | 'expired';
  createdAt: number; expiry: number;
  /** The last time it was compared with the price, which anybody can see. */
  checked: { at: number; price: Amount } | null;
};
export type NewLimit = { symbol: string; side: Side; limit: Amount; amount: Amount; days: number };
export type LimitStep = 'encrypting' | 'allowing' | 'saving';
/** `short` means that the price was right, but the account held less than the order needs. */
export type LimitCheck = 'placed' | 'waiting' | 'short';

/** The rate of a dividend is public. What each investor is owed is not. */
export type Dividend = { symbol: string; rate: Amount; date: number };

/** `partial` means that sharing or unsharing stopped halfway, so only some balances can be read. */
export type Client = { address: string; since: number; partial?: boolean };
/** `received` only counts dividends paid since they started to share. */
export type ClientBooks = { cash: Amount; holdings: Holding[]; owed: Amount; received: Amount };

/** What a block explorer shows for the signed-in address. */
export type PublicRecord = {
  balances: { symbol: string; handle: string }[];
  events: { id: string; date: number; what: string; handle?: string }[];
  /** Where anybody can look the address up. */
  link?: string;
};

export interface BourseData {
  /** True while the numbers are examples and nothing reaches a blockchain. */
  readonly preview: boolean;
  /** The most test money one request can add. */
  readonly fundingLimit: Amount;
  readonly rules: TradingRules;
  /** Whether people can sign in with an email address. */
  readonly emailSignIn: boolean;
  /** How often to look at an open batch, in milliseconds. */
  readonly pollEvery: number;
  /** Gets encryption ready in the background, so that the first order does not have to wait for it. */
  prepare(): void;

  getAccount(): Account;
  subscribe(onChange: () => void): () => void;

  sendCode(email: string): Promise<void>;
  confirmCode(email: string, code: string): Promise<void>;
  connectWallet(): Promise<void>;
  /** Signs in with an account that this browser makes and keeps, so that anybody can try the app at once. */
  useTestUser(): Promise<void>;
  signOut(): Promise<void>;

  verifyIdentity(identity: Identity): Promise<void>;
  addMoney(amount: Amount, onStep: (step: FundingStep) => void): Promise<void>;
  finishOnboarding(): Promise<void>;

  getQuotes(): Promise<Record<string, Quote>>;
  getPriceHistory(symbol: string): Promise<HistoryPoint[]>;
  decryptPortfolio(): Promise<Portfolio>;

  /** The batch that a new order would join now, or an older one if you pass its id. */
  getBatch(symbol: string, side: Side, id?: string): Promise<Batch>;
  decryptOrders(): Promise<Order[]>;
  /** Joins the batch the investor was shown. It fails, and sends nothing, if that batch has already closed. */
  placeOrder(order: { symbol: string; side: Side; amount: Amount; batchId: string }, onStep: (step: OrderStep) => void): Promise<Order>;
  settleBatch(batchId: string, onStep: (step: SettleStep) => void): Promise<void>;
  /** Collects what a settled order bought or sold for, or takes back the deposit of a canceled one. */
  claimOrder(orderId: string): Promise<Order>;

  /** Every finished event, newest first. */
  decryptActivity(): Promise<Activity[]>;

  decryptPlans(): Promise<Plan[]>;
  createPlan(plan: NewPlan): Promise<void>;
  setPlanPaused(planId: string, paused: boolean): Promise<void>;
  topUpPlan(planId: string, amount: Amount): Promise<void>;
  /** Returns the whole unspent budget to cash and ends the plan. */
  endPlan(planId: string): Promise<Amount>;

  /** Limit orders that have not been removed, newest first. */
  decryptLimits(): Promise<LimitOrder[]>;
  createLimit(order: NewLimit, onStep: (step: LimitStep) => void): Promise<void>;
  /** Compares an order with the price now, instead of waiting for Bourse to do it. */
  checkLimit(id: string): Promise<LimitCheck>;
  endLimit(id: string): Promise<void>;

  getDividends(): Promise<Dividend[]>;
  claimDividends(): Promise<Amount>;

  getAccountant(): Promise<Client | null>;
  shareWith(address: string): Promise<void>;
  stopSharing(): Promise<void>;
  /** The people who named the signed-in address as their accountant. */
  getClients(): Promise<Client[]>;
  decryptClient(address: string): Promise<ClientBooks>;

  getPublicRecord(): Promise<PublicRecord>;

  /** Announces a dividend for the shares this account holds. A real issuer would do it, so this is only for trying things out. */
  announceTestDividend(): Promise<void>;

  /** Only the preview has these. They fill empty screens so that people can see full ones. */
  loadExample?(): Promise<void>;
  loadExampleClients?(): Promise<void>;
}

/** An error whose message can be shown to the reader as it is. */
export class DataError extends Error {}
