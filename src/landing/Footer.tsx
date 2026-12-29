import { ArrowUpRight, Mark } from '../components/icons';
import { deployed } from '../docs/contracts';
import { navItems } from './content';

const LINKS = [
  { href: 'https://docs.zama.org/', label: 'Read the Zama docs', tone: '#ffd208', ink: '#0b0b0b' },
  { href: 'https://www.bnbchain.org/', label: 'Visit BNB Chain', tone: '#f0b90b', ink: '#0b0b0b' },
  { href: 'https://testnet.bscscan.com/', label: 'Open testnet BscScan', tone: '#b8bff0', ink: '#0b0b0b' },
  { href: 'https://docs.openzeppelin.com/', label: 'Read OpenZeppelin', tone: '#4355d6', ink: '#ffffff' },
];

export function Footer() {
  return (
    <footer data-cta className="footer" data-theme="dark" data-nav-dark>
      <div className="container footer__top">
        <Mark size={40} />
        <p className="footer__line">What you own is nobody else’s news.</p>
        <nav aria-label="Footer"><ul className="footer__links">
          {navItems.map((i) => <li key={i.href}><a className="link" href={i.href}>{i.label}</a></li>)}
          <li><a className="link" href="/design/">Design system</a></li>
          <li><a className="link" href="/privacy/">Privacy policy</a></li>
          <li><a className="link" href="/terms/">Terms of service</a></li>
        </ul></nav>
      </div>
      <div className="footer__out"><ul className="container">
        {LINKS.map((l) => <li key={l.href}><a className="footer__pill" href={l.href} target="_blank" rel="noreferrer" style={{ '--tone': l.tone, '--tone-ink': l.ink } as React.CSSProperties}>{l.label}<ArrowUpRight width="16" height="16" /><span className="sr-only"> (opens in a new tab)</span></a></li>)}
      </ul></div>
      <p className="container footer__small subtle">{deployed ? 'Bourse runs on BNB Chain’s test network.' : 'Bourse is being built for BNB Chain’s test network, and the app is a preview that uses example data.'} The prices, balances and addresses on this page are examples, and test tokens have no real value. Company logos belong to their owners, who are not connected with Bourse.</p>
    </footer>
  );
}
