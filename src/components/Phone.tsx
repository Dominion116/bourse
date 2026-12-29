import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { assets, cash, linePath, percent, series, total, usd, type Asset } from '../lib/sample';
import { prefersReducedMotion, useInView } from '../lib/motion';
import { marks } from './marks';
import { Backspace, Home, Lock, Person, Search } from './icons';

/** A round avatar holding a company logo or one of our own icons. See marks.tsx for the names. */
export function Token({ mark, tone, ink = '#ffffff', style }: { mark: string; tone: string; ink?: string; style?: CSSProperties }) {
  return (
    <span className="token" style={{ '--tone': tone, '--tone-ink': ink, ...style } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="currentColor">{marks[mark]}</svg>
    </span>
  );
}

export function Phone({ children, label, decorative }: { children: ReactNode; label?: string; decorative?: boolean }) {
  return (
    <div className="phone" data-theme="dark" {...(decorative ? { 'aria-hidden': true } : { role: 'group', 'aria-label': label })}>
      <div className="phone__screen">{children}</div>
    </div>
  );
}

const Delta = ({ value }: { value: number }) => <p className={`num ${value < 0 ? 'phone__down' : 'phone__up'}`}>{percent(value)}</p>;
const Icons = () => <div className="phone__icons"><Home /><Search /><Person /></div>;

function AssetRow({ asset }: { asset: Asset }) {
  return (
    <div className="phone__row">
      <Token mark={asset.mark} tone={asset.tone} ink={asset.ink} />
      <div><p className="phone__name">{asset.symbol}</p><p className="phone__meta">{asset.name}</p></div>
      <div className="phone__row--end"><p className="phone__name num">{usd(asset.price)}</p><Delta value={asset.change} /></div>
    </div>
  );
}

export function MarketScreen() {
  const [first] = assets;
  return (
    <>
      <Icons />
      <div className="phone__panel" style={{ display: 'grid', gap: '2em', background: '#0b0b0b' }}>
        <div className="phone__row">
          <Token mark={first.mark} tone={first.tone} ink={first.ink} />
          <div><p className="phone__name">{first.name}</p><p className="phone__meta">{first.symbol}</p></div>
        </div>
        <div className="phone__row" style={{ justifyContent: 'space-between' }}>
          <Delta value={first.change} />
          <svg className="chart" style={{ flex: 'none', width: '6.5em' }} viewBox="0 0 100 34" aria-hidden="true"><path d={linePath(series(77, 34, 1.4), 100, 34)} fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
        </div>
      </div>
      <div className="phone__pills"><span>All assets</span><span>Stocks</span><span>T-bills</span><span>Your list</span></div>
      <div style={{ display: 'grid', gap: '1.5em', padding: '0.8em 0.4em' }}>{assets.map((a) => <AssetRow key={a.symbol} asset={a} />)}</div>
      <div className="phone__panel phone__row" style={{ marginBlockStart: 'auto' }}>
        <Token mark={cash.mark} tone={cash.tone} ink={cash.ink} />
        <div><p className="phone__name">Cash</p><p className="phone__meta">You can invest this.</p></div>
        <p className="phone__name num">{usd(cash.value)}</p>
      </div>
    </>
  );
}

const RANGES = [['1D', 42, 0.38], ['1W', 991, 1.72], ['1M', 5150, 4.06], ['1Y', 20011, 18.4]] as const;

export function AssetScreen({ interactive }: { interactive?: boolean }) {
  const [range, setRange] = useState(1);
  const [asset] = assets;
  const [, seed, change] = RANGES[range];
  return (
    <>
      <span className="phone__grab" />
      <div className="phone__row" style={{ alignItems: 'flex-start', padding: '0.3em 0.4em 0' }}>
        <span hidden />
        <div>
          <p className="phone__meta">{asset.symbol} · {asset.name}</p>
          <p className="phone__big num">{usd(asset.price)}</p>
          <Delta value={change} />
        </div>
        <Token mark={asset.mark} tone={asset.tone} ink={asset.ink} />
      </div>
      <svg className="chart" viewBox="0 -12 200 140" role="img" aria-label={`An example price line for ${asset.name}.`}>
        <path d="M0 0H200M0 116H200" stroke="#4a4a4a" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
        <path key={range} className="draw" pathLength="1" d={linePath(series(seed, 70, 0.9), 200, 116)} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      <div className="segmented" role="group" aria-label="Chart range">
        {RANGES.map(([label], i) => <button key={label} type="button" tabIndex={interactive ? 0 : -1} aria-pressed={i === range} onClick={() => setRange(i)}>{label}</button>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5em' }}><span className="phone__cta">Buy</span><span className="phone__cta phone__cta--line">Sell</span></div>
      <div style={{ padding: '0.3em 0.4em', display: 'grid', gap: '0.4em' }}>
        <p className="phone__name">You hold {asset.units} shares.</p>
        <p className="phone__meta">Your shares are worth {usd(asset.units * asset.price)}. This number is unlocked on your device and shown only to you.</p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5em' }}>
        {[['Dividend', `${usd(asset.dividend!)} a share`], ['Network', 'BNB Chain']].map(([k, v]) => <div key={k} className="phone__panel"><p className="phone__meta">{k}</p><p className="phone__name" style={{ fontSize: '0.8em' }}>{v}</p></div>)}
      </div>
    </>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'];
const DEMO = ['1', '5', '0'];
const press = (now: string, key: string) => {
  if (key === 'back') return now.slice(0, -1);
  if (key === '.' && now.includes('.')) return now;
  if (/\.\d\d$/.test(now) || now.replace('.', '').length >= 6) return now;
  return now === '0' && key !== '.' ? key : (now || (key === '.' ? '0' : '')) + key;
};

/** A working order pad. It types an example amount the first time it is seen. */
export function OrderScreen() {
  const [amount, setAmount] = useState('');
  const [sent, setSent] = useState(false);
  const [hit, setHit] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const seen = useInView(root, { threshold: 0.6 });

  useEffect(() => {
    if (!seen || touched.current) return;
    if (prefersReducedMotion()) { touched.current = true; setAmount(DEMO.join('')); return; }
    const timers = DEMO.map((key, i) => setTimeout(() => {
      if (touched.current) return;
      setAmount(DEMO.slice(0, i + 1).join(''));
      setHit(key);
      setTimeout(() => setHit(''), 180);
      if (i === DEMO.length - 1) touched.current = true;
    }, 500 + i * 450));
    return () => timers.forEach(clearTimeout);
  }, [seen]);

  const type = (key: string) => {
    setAmount((now) => press(touched.current ? now : '', key));
    touched.current = true;
    setSent(false);
  };
  const [asset] = assets;
  const value = Number(amount) || 0;

  return (
    <>
      <span className="phone__grab" />
      <div className="phone__panel" ref={root} style={{ display: 'grid', justifyItems: 'center', gap: '0.5em', padding: '1.2em 0.8em' }}>
        <div className="phone__row"><Token mark={asset.mark} tone={asset.tone} ink={asset.ink} style={{ fontSize: '0.6em' }} /><span className="phone__name">{asset.symbol}</span></div>
        <p className="phone__big num" style={{ fontSize: '2.2em' }}>${amount || '0'}</p>
        <p className="phone__meta num" role="status" style={{ textAlign: 'center' }}>{sent ? 'Your order joined a group, and its amount is encrypted.' : `That buys about ${(value / asset.price).toFixed(3)} shares.`}</p>
      </div>
      <div className="phone__row" style={{ padding: '0 0.4em' }}>
        <Token mark={cash.mark} tone={cash.tone} ink={cash.ink} style={{ fontSize: '0.8em' }} />
        <div><p className="phone__name">Cash</p><p className="phone__meta">You can invest this.</p></div>
        <p className="phone__name num">{usd(cash.value)}</p>
      </div>
      <div className="keypad">
        {KEYS.map((key) => <button key={key} type="button" data-hit={hit === key} aria-label={key === 'back' ? 'Delete the last digit' : key === '.' ? 'Decimal point' : key} onClick={() => type(key)}>{key === 'back' ? <Backspace /> : key}</button>)}
      </div>
      <button type="button" className="phone__cta" aria-disabled={!value || value > cash.value} onClick={() => value && value <= cash.value && setSent(true)}>
        {value > cash.value ? 'You need more cash' : sent ? 'Order placed' : 'Place the order'}
      </button>
    </>
  );
}

const LIMITS = {
  Buy: { price: 173.28, amount: ['You will spend', '$150.00'], when: 'Your order is placed when NVIDIA costs this much or less.' },
  Sell: { price: 191.52, amount: ['You will sell', '2 shares'], when: 'Your order is placed when NVIDIA costs this much or more.' },
} as const;

/** A waiting limit order, with a switch between buying and selling. */
export function LimitScreen() {
  const [side, setSide] = useState<keyof typeof LIMITS>('Buy');
  const [asset] = assets;
  const { price, amount, when } = LIMITS[side];
  const rows = [['The price is now', usd(asset.price)], amount, ['It waits until', 'Jan 25, 2027']];
  return (
    <>
      <span className="phone__grab" />
      <div className="phone__row" style={{ padding: '0.3em 0.4em' }}>
        <Token mark={asset.mark} tone={asset.tone} ink={asset.ink} />
        <div><p className="phone__name">{asset.name}</p><p className="phone__meta">{asset.symbol}</p></div>
        <span className="badge" style={{ fontSize: '0.75em' }}>Waiting</span>
      </div>
      <div className="segmented" role="group" aria-label="Order type">
        {(['Buy', 'Sell'] as const).map((s) => <button key={s} type="button" aria-pressed={s === side} onClick={() => setSide(s)}>{s}</button>)}
      </div>
      <div className="phone__panel" style={{ display: 'grid', justifyItems: 'center', gap: '0.5em', padding: '1.6em 1em', textAlign: 'center' }}>
        <p className="phone__meta">You set this price.</p>
        <p className="phone__big num" style={{ fontSize: '2.2em' }}>{usd(price)}</p>
        <p className="phone__meta">{when}</p>
      </div>
      <ul style={{ display: 'grid', padding: '0 0.6em' }}>
        {rows.map(([k, v]) => (
          <li key={k} className="phone__row" style={{ minHeight: '2.8em', borderBlockEnd: '1px solid var(--color-hairline)' }}>
            <span className="phone__meta">{k}</span><span className="phone__name num" style={{ textAlign: 'end' }}>{v}</span>
          </li>
        ))}
      </ul>
      <div className="phone__panel phone__row" style={{ marginBlockStart: 'auto' }}>
        <Lock width="1.4em" height="1.4em" />
        <div><p className="phone__name">Other people see only this code.</p><p className="phone__meta mono">0x4be2…f913</p></div>
      </div>
    </>
  );
}

const NEWS = [
  { ...assets[1], title: 'Apple paid you a dividend.', date: 'Dec 11, 2026', body: 'You received $2.60 for your 10 shares.' },
  { ...assets[3], title: 'Your weekly plan ran.', date: 'Dec 7, 2026', body: 'It bought $50.00 of the T-bill fund.' },
  { ...assets[0], title: 'Your order went through.', date: 'Dec 4, 2026', body: 'You now hold 12.5 shares of NVIDIA.' },
  { ...cash, title: 'Your cash arrived.', date: 'Dec 1, 2026', body: 'You added $1,000.00 to your account.' },
];

export function IncomeScreen() {
  return (
    <>
      <Icons />
      {NEWS.map((n) => (
        <div key={n.title} className="phone__panel" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="phone__row" style={{ padding: '1.35em 0.9em' }}>
            <Token mark={n.mark} tone={n.tone} ink={n.ink} />
            <div><p className="phone__name">{n.title}</p><p className="phone__meta">{n.date}</p></div>
          </div>
          <p className="phone__meta" style={{ padding: '0.9em 1.2em', background: '#0b0b0b' }}>{n.body}</p>
        </div>
      ))}
    </>
  );
}

export function ShareScreen({ shared, onChange }: { shared: boolean; onChange: (next: boolean) => void }) {
  const rows = [['Your balances', shared], ['Your order sizes', shared], ['Your limit prices', false]] as const;
  return (
    <>
      <span className="phone__grab" />
      <div className="phone__panel" style={{ display: 'grid', justifyItems: 'center', gap: '0.7em', padding: '1.6em 1em', textAlign: 'center' }}>
        <span className="share__seal" data-shared={shared}><Lock width="2em" height="2em" /></span>
        <p className="phone__name" style={{ fontSize: '1.15em' }}>{shared ? 'Your accountant can look in.' : 'Nobody else can look in.'}</p>
        <p className="phone__meta mono">0x71C7…976F</p>
      </div>
      <div className="phone__panel">
        <label className="switch" style={{ width: '100%', justifyContent: 'space-between', fontSize: '0.9em' }}>
          <span>Share with your accountant</span>
          <input type="checkbox" role="switch" checked={shared} onChange={(e) => onChange(e.target.checked)} />
          <span className="switch__track" />
        </label>
      </div>
      <ul style={{ display: 'grid', padding: '0 0.6em' }}>
        {rows.map(([name, on]) => (
          <li key={name} className="phone__row" style={{ minHeight: '2.8em', borderBlockEnd: '1px solid var(--color-hairline)' }}>
            <span hidden /><span className="phone__name" style={{ fontWeight: 500 }}>{name}</span>
            <span className={`badge ${on ? 'badge--success' : ''}`} style={{ fontSize: '0.75em' }}>{on ? 'Shared' : 'Private'}</span>
          </li>
        ))}
      </ul>
      <p className="phone__meta" style={{ marginBlockStart: 'auto', padding: '0.8em' }}>If you stop sharing, the change applies from that moment on.</p>
    </>
  );
}

export function PortfolioTotal() { return <span className="num">{usd(total)}</span>; }
