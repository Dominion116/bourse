import type { ReactNode } from 'react';
import { href, useRoute } from './router';

type Item = { path?: string; to?: string; label: string };
export const NAV: { label: string; items: Item[] }[] = [
  { label: 'Your money', items: [{ path: '', label: 'Portfolio' }, { path: 'invest', label: 'Invest' }, { path: 'plans', label: 'Plans' }, { path: 'income', label: 'Income' }, { path: 'activity', label: 'Activity' }] },
  { label: 'Your privacy', items: [{ path: 'public', label: 'What others see' }, { path: 'sharing', label: 'Sharing' }, { path: 'statements', label: 'Statements' }, { to: '/docs/', label: 'Docs' }] },
];

export function NavLink({ item, onGo }: { item: Item; onGo?: () => void }) {
  const first = useRoute().split('/')[0];
  return <a href={item.to ?? (item.path ? href(item.path) : '#/')} aria-current={item.path === first ? 'page' : undefined} onClick={onGo}>{item.label}</a>;
}

/** On wide screens the links sit beside the page. Below 1024px the same links are in the header's drop-down menu. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="container shell">
      <nav className="side" aria-label="Main">
        {NAV.map((g) => <div key={g.label}><p className="side__label">{g.label}</p><ul>{g.items.map((i) => <li key={i.label}><NavLink item={i} /></li>)}</ul></div>)}
      </nav>
      {children}
    </div>
  );
}
