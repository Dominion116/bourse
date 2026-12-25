import type { ReactNode } from 'react';
import { formatUsd, worth } from '../data/amount';
import type { Holding, Quote } from '../data/types';
import { percent } from '../lib/sample';
import { AssetToken } from './parts';
import { href } from './router';
import { Money, Units, findAsset } from './store';

export function Change({ value }: { value: number | null }) { return value === null ? <span className="subtle">The change is not known</span> : <span className={value < 0 ? 'down' : 'up'}>{percent(value)}<span className="sr-only"> today</span></span>; }

/** Holdings at public prices. An accountant's view uses the same rows without the links. */
export function Holdings({ holdings, quotes, linked }: { holdings: Holding[]; quotes: Record<string, Quote>; linked?: boolean }) {
  return (
    <ul className="holdings">{holdings.map((h) => {
      const asset = findAsset(h.symbol)!, quote = quotes[h.symbol];
      return (
        <li key={h.symbol}><Row to={linked ? href('invest', h.symbol) : undefined}>
          <AssetToken asset={asset} />
          <div><p className="holdings__name">{h.symbol}</p><p className="subtle">{asset.name}, testnet mock</p></div>
          <div className="holdings__price num"><p>{formatUsd(quote.price)}</p><p><Change value={quote.change} /></p></div>
          <div className="holdings__value num"><p><Money of={worth(h.units, quote.price)} /></p><p className="subtle"><Units of={h.units} symbol={h.symbol} /></p></div>
        </Row></li>
      );
    })}</ul>
  );
}
export const Row = ({ to, children }: { to?: string; children: ReactNode }) => (to ? <a className="holdings__row" href={to}>{children}</a> : <div className="holdings__row">{children}</div>);
