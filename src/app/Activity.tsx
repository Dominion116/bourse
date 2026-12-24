import { useState } from 'react';
import { formatUsd } from '../data/amount';
import type { Activity, ActivityKind } from '../data/types';
import { cash as cashAsset } from '../lib/sample';
import { OpenOrders } from './Orders';
import { AssetToken, Choices, Empty, Page, Ready } from './parts';
import { href } from './router';
import { Money, Units, findAsset, formatDay, useBooks, useReaders } from './store';

type Filter = 'all' | 'trades' | 'dividends' | 'plans' | 'money';
const FILTERS: [Filter, string][] = [['all', 'Everything'], ['trades', 'Trades'], ['dividends', 'Dividends'], ['plans', 'Plans'], ['money', 'Money in']];
const KINDS: Record<ActivityKind, { in: Filter[]; name: (symbol: string) => string }> = {
  deposit: { in: ['money'], name: () => 'You added test dollars' },
  buy: { in: ['trades'], name: (s) => `You bought ${s}` },
  sell: { in: ['trades'], name: (s) => `You sold ${s}` },
  dividend: { in: ['dividends'], name: (s) => `${s} paid you a dividend` },
  'plan-buy': { in: ['trades', 'plans'], name: (s) => `Your plan bought ${s}` },
  'plan-fund': { in: ['plans'], name: (s) => `You funded your ${s} plan` },
  'plan-return': { in: ['plans'], name: (s) => `Your ${s} plan returned its budget` },
};
const size = (n: bigint) => (n < 0n ? -n : n);
const month = (time: number) => new Date(time).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

export function ActivityPage() {
  const readers = useReaders();
  return (
    <Page tab="Activity" title="Everything that happened in your account." lede={`The amounts are decrypted on this device, and ${readers} can read them.`} actions={<a className="btn btn--secondary" href={href('statements')}>Export a statement</a>}>
      <Ready>{() => <List />}</Ready>
    </Page>
  );
}

function List() {
  const { activity } = useBooks();
  const [filter, setFilter] = useState<Filter>('all');
  const shown = activity.filter((a) => filter === 'all' || KINDS[a.kind].in.includes(filter));
  const months = [...new Set(shown.map((a) => month(a.date)))];
  return (
    <div className="stack stack--wide">
      <OpenOrders />
      {!activity.length ? <section className="card"><Empty title="Nothing has happened yet." action={<a className="btn btn--sm" href={href('invest')}>Choose something to buy</a>}>Your trades, dividends and plan purchases will be listed here.</Empty></section> : (
        <>
          <Choices<Filter> label="Kind of activity" options={FILTERS} value={filter} onChange={setFilter} />
          {!shown.length && <section className="card"><p>There is nothing of this kind in your account yet.</p></section>}
          {months.map((m) => (
            <section key={m} className="card" aria-label={m}>
              <h2>{m}</h2>
              <ul className="rows">{shown.filter((a) => month(a.date) === m).map((a) => <Event key={a.id} event={a} />)}</ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

function Event({ event: a }: { event: Activity }) {
  const asset = a.kind === 'deposit' ? cashAsset : findAsset(a.symbol) ?? cashAsset;
  const money = a.cash || a.budget;
  const incoming = a.kind === 'deposit' || a.kind === 'sell' || a.kind === 'dividend' || a.kind === 'plan-return';
  return (
    <li>
      <AssetToken asset={asset} />
      <div><p className="rows__name">{KINDS[a.kind].name(a.symbol ?? '')}</p><p className="subtle num"><span className="keep">{formatDay(a.date)}{a.price ? ',' : ''}</span>{a.price ? <> <span className="keep">at {formatUsd(a.price)} each</span></> : null}</p></div>
      <div className="rows__value num"><p>{incoming ? '+' : '−'}<Money of={size(money)} /></p>{a.units !== 0n && <p className="subtle"><Units of={size(a.units)} symbol={a.symbol!} /></p>}</div>
    </li>
  );
}
