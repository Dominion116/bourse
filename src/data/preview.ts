import { assets, cash as exampleCash, series } from '../lib/sample';
import { toAmount, worth } from './amount';
import { DataError, type Account, type Amount, type BourseData, type HistoryPoint, type Portfolio, type Quote, type Session } from './types';

const KEY = 'bourse-preview';
const DAY = 86_400_000;

type Saved = {
  session: Session | null; verified: boolean; onboarded: boolean;
  cash: string; owed: string; received: string; holdings: { symbol: string; units: string }[];
};
const blank = (): Saved => ({ session: null, verified: false, onboarded: false, cash: '0', owed: '0', received: '0', holdings: [] });

function load(): Saved {
  try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return blank(); }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Add ?fail=code, wallet, identity, money, decrypt or claim to the address to see that error once. */
const failing = new Set(new URLSearchParams(location.search).getAll('fail'));
const maybeFail = (name: string, message: string) => { if (failing.delete(name)) throw new DataError(message); };

const randomAddress = () => `0x${[...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;

type Ethereum = { request(args: { method: string }): Promise<unknown> };

class PreviewData implements BourseData {
  readonly preview = true;
  readonly fundingLimit = toAmount(1000);
  private saved = load();
  private snapshot = this.read();
  private listeners = new Set<() => void>();

  private read(): Account { const { session, verified, onboarded } = this.saved; return { session, verified, onboarded }; }
  private save(change: Partial<Saved>) {
    this.saved = { ...this.saved, ...change };
    try { localStorage.setItem(KEY, JSON.stringify(this.saved)); } catch { /* Private windows can refuse storage. The account then lasts until the tab closes. */ }
    this.snapshot = this.read();
    this.listeners.forEach((l) => l());
  }

  getAccount = () => this.snapshot;
  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };

  async sendCode() { await wait(700); maybeFail('code', 'We could not send the code. Check your connection, then try again.'); }
  async confirmCode(email: string, code: string) {
    await wait(700);
    if (!/^\d{6}$/.test(code)) throw new DataError('That code does not match. Check the six digits and try again.');
    this.save({ session: { address: randomAddress(), method: 'email', email } });
  }
  async connectWallet() {
    maybeFail('wallet', 'Your wallet did not answer. Open it, then try again.');
    const wallet = (window as { ethereum?: Ethereum }).ethereum;
    if (!wallet) throw new DataError('We did not find a wallet in this browser. You can use your email instead.');
    let accounts: unknown;
    try { accounts = await wallet.request({ method: 'eth_requestAccounts' }); } catch { throw new DataError('The request was declined in your wallet. You can try again or use your email.'); }
    const address = Array.isArray(accounts) ? accounts[0] : undefined;
    if (typeof address !== 'string') throw new DataError('Your wallet did not share an address. Unlock it, then try again.');
    this.save({ session: { address, method: 'wallet' } });
  }
  async signOut() { this.save(blank()); }

  /** The details are checked by the form and then dropped. The preview never stores or sends them. */
  async verifyIdentity() {
    await wait(1100);
    maybeFail('identity', 'We could not finish the check. Your details are still here, so you can try again.');
    this.save({ verified: true });
  }
  async addMoney(amount: Amount, onStep: (s: 'sending' | 'encrypting' | 'gas') => void) {
    if (amount > this.fundingLimit) throw new DataError('That is more than one request can add.');
    onStep('sending'); await wait(800);
    maybeFail('money', 'The test dollars did not arrive, and nothing was added. You can try again now.');
    onStep('encrypting'); await wait(900);
    onStep('gas'); await wait(600);
    this.save({ cash: String(BigInt(this.saved.cash) + amount) });
  }
  async finishOnboarding() { this.save({ onboarded: true }); }

  async getQuotes(): Promise<Record<string, Quote>> {
    return Object.fromEntries(assets.map((a) => [a.symbol, { price: toAmount(a.price), change: a.change }]));
  }
  async decryptPortfolio(): Promise<Portfolio> {
    await wait(900);
    maybeFail('decrypt', 'We could not decrypt your balances. Your money has not moved, and you can try again now.');
    const s = this.saved;
    const holdings = s.holdings.map((h) => ({ symbol: h.symbol, units: BigInt(h.units) }));
    return { cash: BigInt(s.cash), holdings, dividends: { owed: BigInt(s.owed), received: BigInt(s.received) }, history: this.history(holdings) };
  }
  private history(holdings: { symbol: string; units: Amount }[]): HistoryPoint[] {
    const now = holdings.reduce((sum, h) => sum + worth(h.units, toAmount(assets.find((a) => a.symbol === h.symbol)!.price)), 0n);
    if (!now) return [];
    const line = series(8123, 30, 0.8);
    const last = line[line.length - 1];
    return line.map((v, i) => ({ date: new Date(Date.now() - (line.length - 1 - i) * DAY).toISOString().slice(0, 10), value: (now * toAmount(1 + (v - last) / 420)) / 1_000_000n }));
  }
  async claimDividends() {
    await wait(900);
    maybeFail('claim', 'The claim did not go through, and your dividend is still waiting for you.');
    const owed = BigInt(this.saved.owed);
    this.save({ cash: String(BigInt(this.saved.cash) + owed), received: String(BigInt(this.saved.received) + owed), owed: '0' });
    return owed;
  }
  async loadExample() {
    this.save({
      holdings: assets.map((a) => ({ symbol: a.symbol, units: String(toAmount(a.units)) })),
      cash: String(BigInt(this.saved.cash) || toAmount(exampleCash.value)),
      owed: String(toAmount(2.6)), received: String(toAmount(7.92)),
    });
  }
}

export const data: BourseData = new PreviewData();
