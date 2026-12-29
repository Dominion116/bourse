import { useState, type CSSProperties } from 'react';
import { assets, cash, total, usd } from '../lib/sample';
import { Handles } from './icons';
import { Token } from './Phone';
import './view-slider.css';

const rows = [
  ...assets.map((a) => ({ ...a, amount: a.units.toLocaleString('en-US'), unit: a.symbol === 'T-bill fund' ? 'units' : 'shares', value: usd(a.units * a.price) })),
  { ...cash, amount: cash.value.toFixed(2), unit: 'dollars', value: usd(cash.value) },
];

function Side({ mine }: { mine: boolean }) {
  return (
    <div className={`view__side ${mine ? '' : 'view__side--public'}`} data-theme={mine ? 'light' : 'dark'}>
      <div className="view__head">
        <div><p className="view__who">{mine ? 'You see this.' : 'Others see this.'}</p><p className="view__total num">{mine ? usd(total) : <span className="mono">0xc9e1…7a04</span>}</p></div>
      </div>
      <ul>
        {rows.map((r) => (
          <li key={r.symbol} className="view__row">
            <Token mark={r.mark} tone={r.tone} ink={r.ink} />
            <span className="view__name">{r.symbol}</span>
            <span className={`view__amount ${mine ? 'num' : 'mono'}`}>{mine ? <>{r.amount} <span className="subtle">{r.unit}</span></> : 'encrypted'}</span>
            <span className={`view__value ${mine ? 'num' : 'mono'}`}>{mine ? r.value : r.handle}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Drag the handle, or use the arrow keys, to swap the owner's view for the public one. */
export function ViewSlider() {
  const [at, setAt] = useState(56);
  return (
    <div className="view" style={{ '--at': `${at}%` } as CSSProperties}>
      <Side mine={false} />
      <div className="view__mine"><Side mine /></div>
      <input type="range" min="0" max="100" value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label="Show more of your own view" aria-valuetext={`${at}% of the table shows your own view.`} />
      <span className="view__bar" aria-hidden="true"><span className="view__grip"><Handles /></span></span>
    </div>
  );
}
