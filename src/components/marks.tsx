import type { ReactNode } from 'react';
import { MarkShape } from './icons';
import { logos } from './logos';

/** Bourse's own icons, for things that have no company behind them. Same 24px grid as the logos. */
const own: Record<string, ReactNode> = {
  treasury: <path d="M12 2.500 22 8v2H2V8zM4 11.500h3v6H4zM10.500 11.500h3v6h-3zM17 11.500h3v6h-3zM2 19h20v2.500H2z" />,
  coin: (
    <>
      <circle cx="12" cy="12" r="10.250" fill="none" stroke="currentColor" strokeWidth="1.750" />
      <g transform="translate(5.900 5.700) scale(.525)"><MarkShape /></g>
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="7.500" r="4.750" />
      <path d="M2.750 21.500c0-4.750 3.750-7.500 9.250-7.500s9.250 2.750 9.250 7.500z" />
    </>
  ),
};

export const marks: Record<string, ReactNode> = {
  ...Object.fromEntries(Object.entries(logos).map(([name, d]) => [name, <path key={name} d={d} />])),
  ...own,
};
