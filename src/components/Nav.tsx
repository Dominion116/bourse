import { useEffect, useId, useRef, useState } from 'react';
import { useScrollFrame } from '../lib/motion';
import { Mark, MenuIcon } from './icons';

export type NavItem = { href: string; label: string };
type Props = { items: NavItem[]; onLogIn?: () => void; onSignUp?: () => void; showLinks?: boolean };

/** Every link in the desktop bar also lives in the drop-down menu below 1024px. */
export function Nav({ items, onLogIn, onSignUp, showLinks = true }: Props) {
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();

  useScrollFrame(() => {
    const line = (root.current?.offsetHeight ?? 0) / 2;
    setDark([...document.querySelectorAll('[data-nav-dark]')].some((el) => {
      const r = el.getBoundingClientRect();
      return r.top <= line && r.bottom > line;
    }));
  });

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); toggle.current?.focus(); } };
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const wide = matchMedia('(min-width: 1024px)');
    const close = () => setOpen(false);
    addEventListener('keydown', key);
    addEventListener('pointerdown', outside);
    wide.addEventListener('change', close);
    return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', outside); wide.removeEventListener('change', close); };
  }, [open]);

  const pick = (then?: () => void) => () => { setOpen(false); then?.(); };

  return (
    <header ref={root} className="nav nav--full" data-theme={dark ? 'dark' : 'light'}>
      <div className="container nav__bar">
        <div className="nav__start">
          <a className="nav__brand" href="/">Bourse</a>
          {showLinks && <nav className="nav__links" aria-label="Main">{items.map((i) => <a key={i.href} className="nav__item" href={i.href}>{i.label}</a>)}</nav>}
        </div>
        <a className="nav__mark" href="/" aria-label="Go to the Bourse home page"><Mark /></a>
        <div className="nav__end">
          {onLogIn && <div className="nav__account">
            <button type="button" className="nav__item" onClick={onLogIn}>Log in</button>
            <button type="button" className="nav__item" onClick={onSignUp}>Sign up</button>
          </div>}
          <button ref={toggle} type="button" className="icon-btn nav__toggle" aria-expanded={open} aria-controls={id} aria-label={open ? 'Close the menu' : 'Open the menu'} onClick={() => setOpen(!open)}><MenuIcon /></button>
        </div>
      </div>
      <nav id={id} className="nav__drop" data-open={open} aria-label="Menu">
        <ul>
          {items.map((i) => <li key={i.href}><a href={i.href} onClick={pick()}>{i.label}</a></li>)}
          {onLogIn && <li><button type="button" onClick={pick(onLogIn)}>Log in</button></li>}
        </ul>
        {onSignUp && <button type="button" className="btn" onClick={pick(onSignUp)}>Sign up</button>}
      </nav>
    </header>
  );
}
