import { useRef, useState, type CSSProperties } from 'react';
import { Token } from '../components/Phone';
import { assets, cash } from '../lib/sample';
import { useEased, usePointer } from '../lib/motion';

const [nvda, aapl, tsla, bill] = assets;
/* Pills with a `secret` stay blurred until someone points at, focuses or taps them. */
const PILLS = [
  { ...nvda, x: 18, y: 11, scale: 1.15, depth: 30 },
  { ...tsla, x: 88, y: 8, scale: 0.95, depth: 20 },
  { ...aapl, x: 9, y: 74, scale: 1, depth: 24 },
  { ...bill, x: 47, y: 92, scale: 1.2, depth: 34 },
  { ...cash, x: 62, y: 6, scale: 0.8, depth: 12 },
  { ...tsla, secret: '4 shares', x: 5, y: 33, scale: 0.8, depth: 10 },
  { ...nvda, secret: '12.5 shares', x: 40, y: 9, scale: 0.9, depth: 14 },
  { ...aapl, secret: '10 shares', x: 94, y: 38, scale: 0.85, depth: 12 },
  { ...cash, secret: '$640.20', x: 88, y: 72, scale: 0.95, depth: 16 },
  { ...bill, secret: '1,000 units', x: 70, y: 86, scale: 0.8, depth: 10 },
];

function Secret({ pill }: { pill: { symbol: string; mark: string; tone: string; ink?: string; secret?: string } }) {
  const [shown, setShown] = useState(false);
  return (
    <button type="button" className="pill pill--secret" data-shown={shown} aria-pressed={shown} aria-label={shown ? `This account holds ${pill.secret} of ${pill.symbol}.` : `Unlock the ${pill.symbol} amount.`} onClick={() => setShown(!shown)}>
      <Token mark={pill.mark} tone={pill.tone} ink={pill.ink} /><span>{pill.secret}</span>
    </button>
  );
}

export function Statement() {
  const root = useRef<HTMLElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const eased = useEased(2, ([x, y]) => {
    field.current?.style.setProperty('--x', x.toFixed(3));
    field.current?.style.setProperty('--y', y.toFixed(3));
  }, 0.06);
  usePointer(root, (x, y) => { eased.target[0] = x; eased.target[1] = y; eased.kick(); });
  return (
    <section ref={root} className="statement" data-theme="dark" data-nav-dark aria-labelledby="statement-title">
      <div ref={field} className="statement__field container">
        <h2 id="statement-title" className="display statement__title">Most crypto trades are public. Your amounts stay private.</h2>
        <p className="statement__why">Many people in Africa and Asia want US stocks and government bonds, but they cannot open an account with a US broker. Digital versions of US stocks give them a way in, and Bourse keeps what they own private.</p>
        <p className="subtle statement__hint">You can unlock a blurred amount by selecting it.</p>
        {PILLS.map((p, i) => (
          <div key={i} className={`statement__pill ${i > 0 && i !== 2 && i !== 3 && i !== 6 && i !== 8 ? 'statement__pill--wide' : ''}`} data-n={i} style={{ left: `${p.x}%`, top: `${p.y}%`, '--d': p.depth, '--s': p.scale } as CSSProperties}>
            {'secret' in p ? <Secret pill={p} /> : <span className="pill"><Token mark={p.mark} tone={p.tone} ink={p.ink} /><span>{p.symbol}</span></span>}
          </div>
        ))}
      </div>
    </section>
  );
}
