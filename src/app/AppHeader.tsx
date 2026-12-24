import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Mark } from '../components/icons';
import { data } from '../data/preview';
import type { Session } from '../data/types';

export function AppHeader({ session, onPrivacy }: { session: Session | null; onPrivacy: () => void }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) { setCopied(false); return; }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('keydown', key);
    addEventListener('pointerdown', outside);
    return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', outside); };
  }, [open]);

  const short = session && `${session.address.slice(0, 6)}…${session.address.slice(-4)}`;
  const copy = async () => { try { await navigator.clipboard.writeText(session!.address); setCopied(true); } catch { setCopied(false); } };

  return (
    <header className="nav">
      <div className="container nav__bar">
        <div className="nav__start"><a className="nav__brand" href="/">Bourse</a></div>
        <a className="nav__mark" href="/" aria-label="Go to the Bourse home page"><Mark /></a>
        <div className="nav__end">
          {session ? (
            <div ref={root} className="menu">
              <button ref={button} type="button" className="menu__button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><span className="sr-only">Account </span><span className="num">{short}</span><ChevronDown width="16" height="16" /></button>
              <div id={id} className="menu__panel" hidden={!open}>
                <p className="menu__who">{session.email ? `You signed in as ${session.email}.` : 'You signed in with your own wallet.'}</p>
                <ul>
                  <li><button type="button" onClick={copy}>{copied ? 'The address is copied' : 'Copy your address'}</button></li>
                  <li><button type="button" onClick={() => { setOpen(false); onPrivacy(); }}>See who can read what</button></li>
                  <li><a href="/">Visit the Bourse website</a></li>
                  <li><button type="button" onClick={() => { setOpen(false); void data.signOut(); }}>Sign out</button></li>
                </ul>
                {data.preview && <p className="menu__note">Signing out clears this preview account.</p>}
                <p className="sr-only" role="status">{copied && 'Your address is copied.'}</p>
              </div>
            </div>
          ) : <button type="button" className="nav__item" onClick={onPrivacy}>Who can read what</button>}
        </div>
      </div>
    </header>
  );
}
