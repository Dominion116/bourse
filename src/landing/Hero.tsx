import { useRef, type CSSProperties, type ReactNode } from 'react';
import { Coin, type CoinHandle } from '../components/Coin';
import { AssetScreen, MarketScreen, Phone } from '../components/Phone';
import { useEased, usePointer, useScrollFrame } from '../lib/motion';
import { APP_URL } from './content';

/* x and y are the coin's centre as a share of the hero. Depth sets how far it follows the pointer. */
const COINS = [
  { x: 2, y: 77, size: 84, angle: 1.05, rotate: 18, depth: 22, from: -30 },
  { x: 17, y: 70, size: 108, angle: 0.32, rotate: -24, depth: 38, from: -40 },
  { x: 27.5, y: 89, size: 88, angle: 0.95, rotate: -56, depth: 16, from: -30 },
  { x: 71.5, y: 60, size: 92, angle: 1.12, rotate: -28, depth: 18, from: 30 },
  { x: 98, y: 45, size: 92, angle: 0.5, rotate: 34, depth: 30, from: 30 },
  { x: 90, y: 86, size: 112, angle: 0.36, rotate: 22, depth: 42, from: 40 },
];

function Coins({ hero }: { hero: React.RefObject<HTMLElement | null> }) {
  const boxes = useRef<(HTMLSpanElement | null)[]>([]);
  const coins = useRef<(CoinHandle | null)[]>([]);
  const n = COINS.length;
  // Values 0 and 1 follow the pointer, 2 follows the scroll, and the rest count each coin's own spins.
  const eased = useEased(3 + n, (v) => COINS.forEach((c, i) => {
    const box = boxes.current[i];
    if (box) box.style.transform = `translate(${(v[0] * c.depth).toFixed(1)}px, ${(v[1] * c.depth - v[2] * c.depth * 4).toFixed(1)}px)`;
    coins.current[i]?.turn(c.angle + v[0] * 0.5 + v[2] * 2.4 + v[3 + i] * Math.PI);
  }), 0.06);
  usePointer(hero, (x, y) => { eased.target[0] = x; eased.target[1] = y; eased.kick(); });
  useScrollFrame(() => {
    const h = hero.current?.offsetHeight ?? 1;
    eased.target[2] = Math.min(scrollY / h, 1);
    eased.kick();
  });
  const spin = (i: number) => { eased.target[3 + i] += 1; eased.kick(); };

  return (
    <div className="hero__coins" aria-hidden="true">
      {COINS.map((c, i) => (
        <span key={i} className="hero__coin" style={{ left: `${c.x}%`, top: `${c.y}%`, '--size': c.size, '--from': `${c.from}vw`, '--i': i } as CSSProperties}>
          <span ref={(el) => { boxes.current[i] = el; }} onPointerEnter={() => spin(i)}><Coin ref={(el) => { coins.current[i] = el; }} angle={c.angle} rotate={c.rotate} size={c.size} /></span>
        </span>
      ))}
    </div>
  );
}

export function Hero({ band }: { band: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const phones = useRef<HTMLDivElement>(null);
  useScrollFrame(() => {
    const p = Math.min(scrollY / (root.current?.offsetHeight ?? 1), 1);
    phones.current?.style.setProperty('--p', p.toFixed(3));
  });
  return (
    <section ref={root} className="hero" aria-labelledby="hero-title">
      <Coins hero={root} />
      <div className="hero__copy container">
        <p className="hero__lede">Buy US stocks without showing anyone how much you own.</p>
        <h1 id="hero-title" className="hero__word display" aria-label="Bourse">
          {[...'Bourse'].map((letter, i) => <span key={i} aria-hidden="true" style={{ '--i': i } as CSSProperties}>{letter}</span>)}
        </h1>
        <a className="btn hero__cta" data-cta href={APP_URL}>Try it with test money</a>
        <p className="hero__note">You get your own wallet and test money. You don’t need an email.</p>
      </div>
      <div ref={phones} className="hero__phones">
        <div className="hero__phone hero__phone--b"><div><Phone decorative><AssetScreen /></Phone></div></div>
        <div className="hero__phone hero__phone--a"><div><Phone decorative><MarketScreen /></Phone></div></div>
      </div>
      <div className="hero__band">{band}</div>
    </section>
  );
}
