import { useRef, useState } from 'react';
import { BatchScale, OrderCoin, Vault } from '../components/illustrations';
import { useScrollFrame } from '../lib/motion';
import { facts } from './content';

/** On wide screens one card stays pinned and its picture follows the fact being read. */
export function Facts() {
  const [active, setActive] = useState(0);
  const items = useRef<(HTMLElement | null)[]>([]);
  useScrollFrame(() => {
    const mid = innerHeight * 0.55;
    let best = 0, gap = Infinity;
    items.current.forEach((el, i) => {
      const r = el!.getBoundingClientRect();
      const d = Math.abs((r.top + r.bottom) / 2 - mid);
      if (d < gap) { gap = d; best = i; }
    });
    setActive(best);
  });
  const pictures = [<OrderCoin key="a" />, <BatchScale key="b" />, <Vault key="c" active={active === 2} />];
  return (
    <section className="facts container" id="how" aria-labelledby="how-title">
      <h2 id="how-title" className="sr-only">This is how Bourse keeps your amounts private.</h2>
      <div className="facts__stage">
        <div className="facts__card">{pictures.map((p, i) => <div key={i} className="facts__picture" data-active={active === i} inert={active !== i}>{p}</div>)}</div>
      </div>
      <div className="facts__list">
        {facts.map((f, i) => (
          <article key={f.figure} className="fact" data-active={active === i} ref={(el) => { items.current[i] = el; }}>
            <div className="fact__picture">{[<OrderCoin key="a" />, <BatchScale key="b" />, <Vault key="c" />][i]}</div>
            <h3 className="fact__head"><span className="fact__figure display">{f.figure}</span> <span className="fact__label">{f.label}</span></h3>
            <p className="fact__body">{f.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
