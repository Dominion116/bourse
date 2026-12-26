import { useRef } from 'react';
import { Coin, type CoinHandle } from '../components/Coin';
import { Nav } from '../components/Nav';
import { APP_URL, navItems } from '../landing/content';
import { useEased, usePointer } from '../lib/motion';

const items = navItems.map((i) => (i.href.startsWith('#') ? { ...i, href: `/${i.href}` } : i));

/** Cloudflare shows this for every address that has no page. The zero in 404 is a coin that follows the pointer. */
export function Missing() {
  const root = useRef<HTMLElement>(null);
  const coin = useRef<CoinHandle>(null);
  const eased = useEased(1, ([x]) => coin.current?.turn(0.35 + x * 1.1), 0.08);
  usePointer(root, (x) => { eased.target[0] = x; eased.kick(); });
  return (
    <>
      <a className="skip" href="#main">Skip to the main content</a>
      <Nav items={items} accountHref={APP_URL} />
      <main ref={root} id="main" tabIndex={-1} className="container missing">
        <p className="missing__code display" aria-hidden="true">4<Coin ref={coin} angle={0.35} rotate={-18} />4</p>
        <h1 className="headline">This page does not exist.</h1>
        <p>The address may have a typo, or the page may have moved.</p>
        <div className="missing__links">
          <a className="btn" href="/">Go to the home page</a>
          <a className="btn btn--secondary" href={APP_URL}>Open the app</a>
        </div>
      </main>
    </>
  );
}
