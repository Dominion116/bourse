import { useRef, useState, type ReactNode } from 'react';
import { AssetScreen, IncomeScreen, LimitScreen, OrderScreen, Phone, ShareScreen, Token } from '../components/Phone';
import { useScrollFrame } from '../lib/motion';
import { assets, total, usd } from '../lib/sample';
import { APP_URL } from './content';

export function Showcase() {
  const [shared, setShared] = useState(true);
  const [active, setActive] = useState(0);
  const slides = useRef<(HTMLElement | null)[]>([]);
  useScrollFrame(() => {
    const mid = innerHeight / 2;
    const i = slides.current.findIndex((el) => { const r = el!.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
    if (i >= 0) setActive(i);
  });

  const content: { id: string; eyebrow: string; title: string; body: string; screen: ReactNode; label: string; extra: ReactNode }[] = [
    {
      id: 'app-stock', eyebrow: 'You follow a stock', title: 'The price is public, and how much you own is not.',
      body: 'Everyone sees the same chart. The number of shares you own is unlocked on your device, so nobody else can read it unless you share your account with an accountant.',
      label: 'An example stock page', screen: <AssetScreen interactive />,
      extra: <a className="btn" data-cta href={APP_URL}>Try it with test money</a>,
    },
    {
      id: 'app-order', eyebrow: 'You place an order', title: 'You type an amount, and we never learn it.',
      body: 'Try the keypad. In the app, the amount is encrypted in your browser before the order is sent.',
      label: 'An example order page', screen: <OrderScreen />,
      extra: <ul className="showcase__tokens">{assets.map((a) => <li key={a.symbol}><Token mark={a.mark} tone={a.tone} ink={a.ink} /><span className="sr-only">You can buy {a.symbol}.</span></li>)}</ul>,
    },
    {
      id: 'app-limit', eyebrow: 'You place a limit order', title: 'Your limit order is encrypted.',
      body: 'Choose the price you want, and Bourse places your order when the market reaches it. Your price and your amount are encrypted, so other people can see that an order exists, but not those numbers.',
      label: 'An example limit order', screen: <LimitScreen />,
      extra: <div className="card showcase__note"><Token mark={assets[0].mark} tone={assets[0].tone} ink={assets[0].ink} /><div><p>Your order is waiting.</p><p className="subtle">It can wait for up to 30 days.</p></div></div>,
    },
    {
      id: 'app-income', eyebrow: 'You earn income', title: 'Your dividends arrive without an audience.',
      body: 'Dividends, finished orders and weekly plans are listed in one place. Only you can read the amounts, unless you share them with an accountant.',
      label: 'An example activity page', screen: <IncomeScreen />,
      extra: <div className="card showcase__note"><Token mark={assets[1].mark} tone={assets[1].tone} ink={assets[1].ink} /><div><p>Apple paid you a dividend.</p><p className="subtle num">You received $2.60.</p></div></div>,
    },
    {
      id: 'app-share', eyebrow: 'You share access', title: 'Your accountant sees what you allow.',
      body: 'Use the switch to give access or take it away. The prices of your limit orders stay private in both cases.',
      label: 'An example sharing page', screen: <ShareScreen shared={shared} onChange={setShared} />,
      extra: <div className="card showcase__note" role="status"><Token mark="person" tone={shared ? 'var(--color-primary)' : 'var(--color-ink-subtle)'} /><div><p className="subtle">{shared ? 'Your accountant sees this total.' : 'Your accountant sees no total.'}</p><p className={shared ? 'showcase__total num' : 'showcase__total mono'}>{shared ? usd(total) : '0xc9e1…7a04'}</p></div></div>,
    },
  ];

  return (
    <section className="showcase container" id="app" aria-labelledby="app-title">
      <h2 id="app-title" className="sr-only">These are the main screens of the app.</h2>
      <nav className="showcase__rail" aria-label="App screens">
        <ol>{content.map((s, i) => <li key={s.id}><a href={`#${s.id}`} aria-label={`${s.eyebrow}.`} aria-current={active === i ? 'true' : undefined} /></li>)}</ol>
      </nav>
      <div>
        {content.map((s, i) => (
          <article key={s.id} id={s.id} className="slide" ref={(el) => { slides.current[i] = el; }}>
            <div className="slide__phone"><Phone label={s.label}>{s.screen}</Phone></div>
            <div className="slide__copy">
              <p className="eyebrow">{s.eyebrow}</p>
              <h3 className="headline">{s.title}</h3>
              <p className="slide__body">{s.body}</p>
              {s.extra}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
