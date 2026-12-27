import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { formatUnits, formatUsd, worth } from '../data/amount';
import { data } from '../data';
import type { Activity, Amount, Batch, LimitOrder, Order, Plan, Portfolio, Quote, Side } from '../data/types';
import { DataError } from '../data/types';
import { assets, type Asset } from '../lib/sample';

export type Books = { portfolio: Portfolio; quotes: Record<string, Quote>; orders: Order[]; plans: Plan[]; limits: LimitOrder[]; activity: Activity[]; shared: boolean };
export type Sheet = { symbol: string; side: Side } | { orderId: string };

type Store = {
  books: Books | null; error: string;
  /** Reads everything again. Screens keep showing the old numbers until the new ones arrive. */
  refresh: () => Promise<void>;
  retry: () => void;
  hidden: boolean; setHidden: (hidden: boolean) => void;
  say: (message: string) => void;
  sheet: Sheet | null; openSheet: (sheet: Sheet | null) => void;
  showPrivacy: () => void;
};
export const useAccount = () => useSyncExternalStore(data.subscribe, data.getAccount);
const Context = createContext<Store | null>(null);
export const useStore = () => useContext(Context)!;
/** For screens inside <Ready>, where the balances have already been decrypted. */
export const useBooks = () => useStore().books!;

export const messageOf = (e: unknown) => (e instanceof DataError ? e.message : 'Something stopped this from finishing. You can try again now.');

const HIDE = 'bourse-hide';
const wasHidden = () => { try { return localStorage.getItem(HIDE) === '1'; } catch { return false; } };

export function StoreProvider({ showPrivacy, children }: { showPrivacy: () => void; children: ReactNode }) {
  const [books, setBooks] = useState<Books | null>(null);
  const [error, setError] = useState('');
  const [hidden, setHide] = useState(wasHidden);
  const [message, setMessage] = useState('');
  const [sheet, openSheet] = useState<Sheet | null>(null);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const [portfolio, quotes, orders, plans, limits, activity, accountant] = await Promise.all([data.decryptPortfolio(), data.getQuotes(), data.decryptOrders(), data.decryptPlans(), data.decryptLimits(), data.decryptActivity(), data.getAccountant()]);
      if (mine !== latest.current) return;
      setBooks({ portfolio, quotes, orders, plans, limits, activity, shared: !!accountant });
      setError('');
    } catch (e) { if (mine === latest.current) { setBooks(null); setError(messageOf(e)); } }
  }, []);
  const retry = useCallback(() => { setError(''); void refresh(); }, [refresh]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { if (!message) return; const t = setTimeout(() => setMessage(''), 6000); return () => clearTimeout(t); }, [message]);

  const setHidden = useCallback((hide: boolean) => {
    setHide(hide);
    setMessage('');
    try { localStorage.setItem(HIDE, hide ? '1' : ''); } catch { /* The choice then lasts until the page closes. */ }
  }, []);
  const value = useMemo(() => ({ books, error, refresh, retry, hidden, setHidden, say: setMessage, sheet, openSheet, showPrivacy }), [books, error, refresh, retry, hidden, setHidden, sheet, showPrivacy]);
  return (
    <Context value={value}>
      {children}
      <div className="toast" role="status" data-show={!!message}>{message}</div>
    </Context>
  );
}

/* ---------- Amounts, which respect the choice to hide them ---------- */
const Dots = () => <><span aria-hidden="true">••••••</span><span className="sr-only">This amount is hidden.</span></>;
export function Money({ of }: { of: Amount }) { return useStore().hidden ? <Dots /> : <>{formatUsd(of)}</>; }
export function Units({ of, symbol }: { of: Amount; symbol: string }) { return <>{useStore().hidden ? <Dots /> : formatUnits(of)} {unitName(symbol, of)}</>; }

/** Who can read this account, for the middle of a sentence. It has to stay true after somebody shares. */
export const useReaders = () => (useStore().books?.shared ? 'only you and your accountant' : 'only you');

/* ---------- Small facts several screens need ---------- */
export const findAsset = (symbol?: string): Asset | undefined => assets.find((a) => a.symbol === symbol);
export const unitName = (symbol: string, units?: Amount) => `${symbol === 'T-bill fund' ? 'unit' : 'share'}${units === 1_000_000n ? '' : 's'}`;
export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
export const formatDay = (time: number) => new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const formatMoment = (time: number) => new Date(time).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
/** What an unfinished order is worth now. */
export const orderWorth = (o: Order, quotes: Record<string, Quote>) => (o.side === 'buy' ? o.amount : o.fill ?? worth(o.amount, quotes[o.symbol].price));
export const heldUnits = (books: Books, symbol: string) => books.portfolio.holdings.find((h) => h.symbol === symbol)?.units ?? 0n;

/* ---------- Hooks ---------- */
/** Where a waiting order stands, in a sentence. A batch can be read a moment after its order. */
export function batchLine(batch: Batch | null, now: number) {
  if (!batch) return 'We are looking at the batch.';
  if (batch.state === 'settling') return 'The batch is settling now.';
  if (batch.state === 'open' && batch.closesAt !== null && batch.closesAt > now) return `The batch is open for ${clock(batch.closesAt - now)}.`;
  return batch.state === 'open' ? 'The batch is ready to settle.' : 'The batch has settled.';
}

/** Loads one thing for a screen and keeps the message to show if it fails. */
export function useLoad<T>(work: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ value?: T; error: string }>({ error: '' });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let current = true;
    work().then((value) => { if (current) setState({ value, error: '' }); }, (e) => { if (current) setState({ error: messageOf(e) }); });
    return () => { current = false; };
  }, [turn, ...deps]); // eslint-disable-line
  return { ...state, reload: () => { setState((s) => ({ ...s, error: '' })); setTurn((t) => t + 1); } };
}

export function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return now;
}

/** Follows one batch, or whichever batch is open now when there is no id. */
export function useBatch(symbol: string, side: Side, id?: string) {
  const [batch, setBatch] = useState<Batch | null>(null);
  useEffect(() => {
    let current = true;
    const read = () => { data.getBatch(symbol, side, id).then((b) => { if (current) setBatch(b); }, () => { /* The next reading is moments away. */ }); };
    setBatch(null);
    read();
    const t = setInterval(read, data.pollEvery);
    return () => { current = false; clearInterval(t); };
  }, [symbol, side, id]);
  return batch;
}
export const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
