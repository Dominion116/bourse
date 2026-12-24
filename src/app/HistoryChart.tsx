import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatUsd, toNumber } from '../data/amount';
import type { Amount, HistoryPoint } from '../data/types';

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

type Props = {
  points: HistoryPoint[];
  label: string;
  /** Says one reading aloud. */
  say: (day: string, value: string) => string;
  column?: string;
};

/** One line, one axis. The readout works with a pointer, a finger or the arrow keys, and a table holds every value. */
export function HistoryChart({ points, label, say, column = 'Worth' }: Props) {
  const [at, setAt] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const values = points.map((p) => toNumber(p.value));
  const low = Math.min(...values), high = Math.max(...values);
  const last = points.length - 1;
  const x = (i: number) => (i / last) * 100;
  const y = (v: number) => (high === low ? 50 : 100 - ((v - low) / (high - low)) * 100);
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(v).toFixed(2)}`).join('');
  const shown = Math.min(at ?? last, last);
  // The T-bill fund moves by less than a cent a day, so small prices keep more decimals.
  const full = (v: Amount) => (high < 10 ? '$' + toNumber(v).toFixed(4) : formatUsd(v));
  const edge = (v: Amount) => (high < 10 ? full(v) : formatUsd(v).replace(/\.\d+$/, ''));

  const move = (e: PointerEvent) => { const r = plot.current!.getBoundingClientRect(); setAt(Math.max(0, Math.min(last, Math.round(((e.clientX - r.left) / r.width) * last)))); };
  const key = (e: KeyboardEvent) => {
    const to = { ArrowLeft: shown - 1, ArrowRight: shown + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(last, to)));
  };

  return (
    <div className="history">
      <div className="history__frame">
        <div
          ref={plot} className="history__plot" tabIndex={0} role="slider" aria-label={label} aria-valuemin={0} aria-valuemax={last} aria-valuenow={shown}
          aria-valuetext={say(day(points[shown].date), full(points[shown].value))}
          onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 0H100M0 100H100" className="history__grid" /><path d={line} className="history__line" />
          </svg>
          {at !== null && <span className="history__cross" style={{ left: `${x(shown)}%` }} />}
          <span className="history__dot" style={{ left: `${x(shown)}%`, top: `${y(values[shown])}%` }} />
          {at !== null && <span className="history__tip num" style={{ left: `${x(shown)}%`, translate: `${-x(shown)}% 0` }}><strong>{full(points[shown].value)}</strong> {day(points[shown].date)}</span>}
        </div>
        <div className="history__y num" aria-hidden="true"><span>{edge(points[values.indexOf(high)].value)}</span><span>{edge(points[values.indexOf(low)].value)}</span></div>
      </div>
      <p className="history__x num" aria-hidden="true"><span>{day(points[0].date)}</span><span>{day(points[last].date)}</span></p>
      <details className="history__table">
        <summary>See every day as a table</summary>
        <div tabIndex={0} role="region" aria-label="Daily values"><table><thead><tr><th scope="col">Day</th><th scope="col">{column}</th></tr></thead><tbody>{[...points].reverse().map((p) => <tr key={p.date}><th scope="row">{day(p.date)}</th><td className="num">{full(p.value)}</td></tr>)}</tbody></table></div>
      </details>
    </div>
  );
}
