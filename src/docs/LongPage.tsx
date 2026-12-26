import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Mark } from '../components/icons';
import { Nav } from '../components/Nav';
import { StickyCta } from '../components/StickyCta';
import { APP_URL, navItems } from '../landing/content';
import { deployed } from './contracts';

const items = navItems.map((i) => (i.href.startsWith('#') ? { ...i, href: `/${i.href}` } : i));
export type Section = { id: string; title: string; body: ReactNode };

/** The docs and the legal pages share this: a title, a list of sections that follows the reader, and a footer. */
export function LongPage({ title, lede, sections, invite }: { title: string; lede: ReactNode; sections: Section[]; invite?: string }) {
  const [active, setActive] = useState(sections[0].id);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const seen = new Set<string>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) seen.add(e.target.id); else seen.delete(e.target.id);
      const first = sections.find((s) => seen.has(s.id));
      if (first) setActive(first.id);
    }, { rootMargin: '-15% 0px -55% 0px' });
    root.current?.querySelectorAll('section').forEach((s) => io.observe(s));
    // The page draws itself after the browser has already looked for the section in the address.
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
    return () => io.disconnect();
  }, [sections]);
  return (
    <>
      <a className="skip" href="#main">Skip to the main content</a>
      <Nav items={items} accountHref={APP_URL} />
      <main id="main" tabIndex={-1} className="container docs">
        <header className="docs__head"><h1 className="display docs__title">{title}</h1><p>{lede}</p>{invite && <a className="btn" data-cta href={APP_URL}>{invite}</a>}</header>
        <div className="docs__grid">
          <nav className="docs__nav" aria-label="On this page"><ul>{sections.map((s) => <li key={s.id}><a href={`#${s.id}`} aria-current={active === s.id ? 'true' : undefined}>{s.title}</a></li>)}</ul></nav>
          <div ref={root} className="docs__body">
            {sections.map((s) => <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}><h2 id={`${s.id}-title`}>{s.title}</h2>{s.body}</section>)}
            {invite && <a className="btn" data-cta href={APP_URL}>{invite}</a>}
          </div>
        </div>
      </main>
      <footer data-cta className="container docs__foot">
        <Mark />
        <div>
          <p className="subtle">{deployed ? 'Bourse runs on test money.' : 'Bourse runs on test money and example prices.'} Company names belong to their owners, who are not connected with Bourse.</p>
          <nav aria-label="Footer"><ul className="docs__footlinks"><li><a href="/docs/">Docs</a></li><li><a href="/privacy/">Privacy policy</a></li><li><a href="/terms/">Terms of service</a></li></ul></nav>
        </div>
      </footer>
      {invite && <StickyCta href={APP_URL}>{invite}</StickyCta>}
    </>
  );
}
