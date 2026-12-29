import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Mark, MenuIcon, Person } from '../components/icons';
import { data } from '../data';
import type { Session } from '../data/types';
import { scan } from '../docs/contracts';
import { NAV, NavLink } from './Shell';
import { shortAddress } from './store';

type Props = { session: Session | null; full: boolean; onPrivacy: () => void };

/** Signed in, the header holds the account menu, and below 1024px the drop-down menu with every screen. */
export function AppHeader({ session, full, onPrivacy }: Props) {
  const [open, setOpen] = useState<'account' | 'menu' | null>(null);
  const [copied, setCopied] = useState(false);
  const root = useRef<HTMLElement>(null);
  const account = useRef<HTMLButtonElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = () => setOpen(null);

  useEffect(() => {
    if (!open) { setCopied(false); return; }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); (open === 'menu' ? toggle : account).current?.focus(); } };
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) close(); };
    const wide = matchMedia('(min-width: 1024px)');
    addEventListener('keydown', key);
    addEventListener('pointerdown', outside);
    wide.addEventListener('change', close);
    return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', outside); wide.removeEventListener('change', close); };
  }, [open]);

  const copy = async () => { try { await navigator.clipboard.writeText(session!.address); setCopied(true); } catch { setCopied(false); } };
  const flip = (which: 'account' | 'menu') => setOpen(open === which ? null : which);

  return (
    <header ref={root} className="nav nav--full">
      <div className="container nav__bar">
        <div className="nav__start"><a className="nav__brand" href="/">Bourse</a></div>
        <a className="nav__mark" href="/" aria-label="Go to the Bourse home page"><Mark /></a>
        <div className="nav__end">
          {session ? (
            <div className="menu">
              <button ref={account} type="button" className="menu__button" aria-expanded={open === 'account'} aria-controls={id} onClick={() => flip('account')}><span className="sr-only">Account </span><Person /><span className="num">{shortAddress(session.address)}</span><ChevronDown width="16" height="16" /></button>
              <div id={id} className="menu__panel" hidden={open !== 'account'}>
                <p className="menu__who">{session.email ? `You signed in as ${session.email}.` : session.method === 'test' ? 'You are using a test account, which is kept only in this browser.' : 'You signed in with your own wallet.'}</p>
                <ul>
                  <li><button type="button" onClick={copy}>{copied ? 'The address is copied' : 'Copy your address'}</button></li>
                  {!data.preview && <li><a href={scan(session.address)} target="_blank" rel="noreferrer">See your wallet on the public record<span className="sr-only"> (opens in a new tab)</span></a></li>}
                  <li><button type="button" onClick={() => { close(); onPrivacy(); }}>See who can read what</button></li>
                  <li><a href="/">Visit the Bourse website</a></li>
                  <li><button type="button" onClick={() => { close(); history.replaceState(null, '', location.pathname + location.search + '#/'); void data.signOut(); }}>Sign out</button></li>
                </ul>
                {data.preview && <p className="menu__note">Signing out clears this preview account.</p>}
                <p className="sr-only" role="status">{copied && 'Your address is copied.'}</p>
              </div>
            </div>
          ) : <button type="button" className="nav__item" onClick={onPrivacy}>Who can read what</button>}
          {full && <button ref={toggle} type="button" className="icon-btn nav__toggle" aria-expanded={open === 'menu'} aria-controls={`${id}menu`} aria-label={open === 'menu' ? 'Close the menu' : 'Open the menu'} onClick={() => flip('menu')}><MenuIcon /></button>}
        </div>
      </div>
      {full && <nav id={`${id}menu`} className="nav__drop" data-open={open === 'menu'} aria-label="Menu"><ul>{NAV.flatMap((g) => g.items).map((i) => <li key={i.label}><NavLink item={i} onGo={close} /></li>)}</ul></nav>}
    </header>
  );
}
