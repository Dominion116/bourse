import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PrivacyTable } from '../app/PrivacyTable';
import { Mark } from '../components/icons';
import { Nav } from '../components/Nav';
import { APP_URL, navItems } from '../landing/content';
import { contracts, deployed, scan } from './contracts';

const items = navItems.map((i) => (i.href.startsWith('#') ? { ...i, href: `/${i.href}` } : i));

const SECTIONS: { id: string; title: string; body: ReactNode }[] = [
  {
    id: 'start', title: 'What Bourse is', body: <>
      <p>Bourse is an app for investing in tokenized US stocks and a Treasury bill fund on BNB Chain. Your balances and order sizes are encrypted with Zama’s FHEVM, which lets a contract do sums on numbers it cannot read.</p>
      <p>Everything here is built for BNB Chain testnet, which is chain 97. The stocks are test copies, the dollars are test money, and neither has any real value.</p>
      {!deployed && <p className="note">The app is a preview today. It uses example data in your browser, and it does not send anything to the chain yet.</p>}
    </>,
  },
  {
    id: 'try', title: 'Try it in a few minutes', body: <>
      <p>You do not need any tBNB, because Bourse sends you some for the network fees.</p>
      <ol className="docs__steps">
        <li><strong>Open the app and sign in.</strong> Then pass the identity check with made-up details, and add test dollars.</li>
        <li><strong>Buy some NVDAon.</strong> If you are alone in the batch, you can wait for somebody else or go ahead anyway. A batch of one settles after three minutes.</li>
        <li><strong>Settle the batch and claim your shares.</strong> The order window takes you through both.</li>
        <li><strong>Announce a test dividend.</strong> The button is on the Income page. You can claim your part right after it.</li>
        <li><strong>Open “What others see”.</strong> It puts your real amounts next to the codes that everybody else finds.</li>
      </ol>
      {deployed && <p>To look around with example data instead, <a className="link" href={`${APP_URL}?preview`}>open the preview</a>.</p>}
    </>,
  },
  {
    id: 'order', title: 'How an order works', body: <>
      <ol className="docs__steps">
        <li><strong>You type an amount.</strong> It is encrypted on your device before it is sent.</li>
        <li><strong>Your order joins a batch.</strong> Each asset has one open batch for buyers and one for sellers.</li>
        <li><strong>The batch closes.</strong> That can happen once three investors have joined, or once its three-minute window ends.</li>
        <li><strong>Only the total is decrypted.</strong> The whole batch trades at one price, so no single order is shown.</li>
        <li><strong>You claim your part.</strong> It arrives as an encrypted balance that only you can read.</li>
      </ol>
      <p>Anyone can settle a batch that is ready. Bourse does it for you if you leave, so an order never depends on you staying on the page.</p>
      <p>An order cannot be taken back once it has joined. If people could leave, the change in the total would give their amount away.</p>
    </>,
  },
  { id: 'who', title: 'Who can read what', body: <><p>This table covers every kind of information in the app.</p><PrivacyTable /></> },
  {
    id: 'server', title: 'What our server receives', body: <>
      <p>Your balances and orders never pass through our server. Your browser talks to BNB Chain and to Zama directly.</p>
      <ul className="docs__list">
        <li><strong>The identity check gets three things.</strong> They are your address, your country and your date of birth. The server signs an approval and keeps none of them. Your name never leaves your browser.</li>
        <li><strong>The network fee request gets your address.</strong> The contract that pays it out records the address publicly.</li>
        <li><strong>Privy handles email sign-in.</strong> It receives your email address and looks after the wallet it makes for you. If you connect your own wallet, Privy is not involved.</li>
      </ul>
    </>,
  },
  {
    id: 'limits', title: 'Where the privacy ends', body: <>
      <p>Encryption hides amounts. It does not hide everything, and you should know what is left.</p>
      <ul className="docs__list">
        <li><strong>Your address is public.</strong> People can see which batches it joined and which assets those batches traded.</li>
        <li><strong>A small batch protects you less.</strong> If you are alone, the total is your order. If there are two of you, the other investor can subtract their own amount and find yours.</li>
        <li><strong>Three investors are not a promise.</strong> An order can be for zero, and nobody can tell, so a batch may be smaller than it looks.</li>
        <li><strong>Money is visible on its way in.</strong> The amount you add is public at the moment it is wrapped into cUSD.</li>
        <li><strong>Sharing cannot be undone for the past.</strong> When you remove an accountant, they cannot read any new balance. They keep access to the balances and orders they could already read.</li>
      </ul>
    </>,
  },
  {
    id: 'dividends', title: 'How dividends work', body: <>
      <p>The issuer announces a rate for each share, and that rate is public. The contract multiplies it by your encrypted balance, so what you are owed is encrypted as well.</p>
      <p>The sum stays correct when you buy or sell between two dividends. You claim it as cUSD whenever you like. The Treasury bill fund pays no dividend, because its price rises a little every day instead.</p>
    </>,
  },
  {
    id: 'plans', title: 'How plans work', body: <>
      <p>You set an amount, a budget and how often to buy. The amount and the budget are encrypted, and the contract always spends the smaller of the amount and what is left, so a plan can never go over its budget.</p>
      <p>Each purchase joins a normal batch. People can see that your plan ran, but not what it spent. You can pause it, add to it or take back the unspent money at any time.</p>
    </>,
  },
  {
    id: 'contracts', title: 'Contracts', body: <>
      <p>{contracts.some((c) => c.addresses.length) ? 'You can read each contract on BscScan.' : 'The contracts are not deployed yet. Each address will be linked here as soon as it is live on testnet.'}</p>
      <table className="docs__contracts"><thead><tr><th scope="col">Contract</th><th scope="col">What it does</th><th scope="col">Address</th></tr></thead><tbody>
        {contracts.map((c) => <tr key={c.name}><th scope="row">{c.name}</th><td>{c.job}</td><td>{c.addresses.length ? c.addresses.map((a) => <div key={a.address}>{a.label && <span className="subtle">{a.label} </span>}<a className="link mono" href={scan(a.address)} target="_blank" rel="noreferrer">{a.address.slice(0, 6)}…{a.address.slice(-4)}<span className="sr-only"> (opens in a new tab)</span></a></div>) : <span className="subtle">Not deployed yet</span>}</td></tr>)}
      </tbody></table>
    </>,
  },
  {
    id: 'mainnet', title: 'What changes on mainnet', body: <>
      <p>The real tokens already trade on BNB Chain mainnet. Moving there means replacing three test parts:</p>
      <ul className="docs__list">
        <li>A licensed identity provider would replace our test check.</li>
        <li>The issuer’s own mint, or an exchange, would replace our test venue.</li>
        <li>Real tokens and stablecoins would replace the mocks.</li>
      </ul>
      <p>Hiding which asset an address trades is not part of this version. It would need one batch that covers every asset at once.</p>
    </>,
  },
];

export function Docs() {
  const [active, setActive] = useState(SECTIONS[0].id);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const seen = new Set<string>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) seen.add(e.target.id); else seen.delete(e.target.id);
      const first = SECTIONS.find((s) => seen.has(s.id));
      if (first) setActive(first.id);
    }, { rootMargin: '-15% 0px -55% 0px' });
    root.current?.querySelectorAll('section').forEach((s) => io.observe(s));
    // The page draws itself after the browser has already looked for the section in the address.
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
    return () => io.disconnect();
  }, []);
  return (
    <>
      <a className="skip" href="#main">Skip to the main content</a>
      <Nav items={items} accountHref={APP_URL} />
      <main id="main" tabIndex={-1} className="container docs">
        <header className="docs__head"><h1 className="display docs__title">How Bourse keeps your amounts to yourself.</h1><p>This explains what is encrypted, what is public, and where the limits are.</p></header>
        <div className="docs__grid">
          <nav className="docs__nav" aria-label="On this page"><ul>{SECTIONS.map((s) => <li key={s.id}><a href={`#${s.id}`} aria-current={active === s.id ? 'true' : undefined}>{s.title}</a></li>)}</ul></nav>
          <div ref={root} className="docs__body">
            {SECTIONS.map((s) => <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}><h2 id={`${s.id}-title`}>{s.title}</h2>{s.body}</section>)}
            <a className="btn" href={APP_URL}>Open the app</a>
          </div>
        </div>
      </main>
      <footer className="container docs__foot"><Mark /><p className="subtle">{deployed ? 'Bourse runs on test money.' : 'Bourse runs on test money and example prices.'} Company names belong to their owners, who are not connected with Bourse.</p></footer>
    </>
  );
}
