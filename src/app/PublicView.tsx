import { tokenName, worth } from '../data/amount';
import { data } from '../data';
import { cash as cashAsset } from '../lib/sample';
import { unfinished } from './Orders';
import { AssetToken, Failed, Page, Ready, Waiting } from './parts';
import { useState } from 'react';
import { Money, Units, orderWorth, findAsset, formatDay, shortAddress, useAccount, useBooks, useLoad, useReaders, useStore } from './store';

/** Money that sits in a plan or an open batch, which are separate contracts. */
const ASIDE = 'Set aside';
const shortHandle = (h: string) => `${h.slice(0, 8)}…${h.slice(-4)}`;

export function PublicPage() {
  const { hidden, setHidden } = useStore();
  return (
    <Page tab="What others see" title="This is what other people see." lede="You can read your own amounts. Anyone who looks up your address finds a code in place of each one." actions={hidden && <button type="button" className="btn btn--secondary" onClick={() => setHidden(false)}>Show the amounts</button>}>
      <Ready>{() => <Compare />}</Ready>
    </Page>
  );
}

function Compare() {
  const { portfolio, quotes, orders, plans } = useBooks();
  const [whole, setWhole] = useState(false);
  const session = useAccount().session!;
  const readers = useReaders();
  const record = useLoad(() => data.getPublicRecord(), [portfolio]);
  if (record.error) return <Failed action="Load the public record again" onRetry={record.reload}>{record.error}</Failed>;
  if (!record.value) return <Waiting rows={4}>Your public record is loading.</Waiting>;
  const rows = [{ symbol: 'cUSD', units: portfolio.cash, value: portfolio.cash }, ...portfolio.holdings.map((h) => ({ ...h, value: worth(h.units, quotes[h.symbol].price) }))];
  const aside = plans.reduce((sum, p) => sum + p.remaining, 0n) + unfinished(orders).reduce((sum, o) => sum + orderWorth(o, quotes), 0n);
  if (aside) rows.push({ symbol: ASIDE, units: aside, value: aside });
  const events = whole ? record.value.events : record.value.events.slice(0, 8);
  const total = rows.reduce((sum, r) => sum + r.value, 0n);
  const token = (symbol: string) => <AssetToken asset={findAsset(symbol) ?? cashAsset} />;
  const handle = (symbol: string) => record.value!.balances.find((b) => b.symbol === symbol)?.handle ?? '';
  return (
    <div className="stack stack--wide">
      <div className="compare">
        <section className="compare__side" aria-labelledby="mine-title">
          <h2 id="mine-title">You see this.</h2>
          <p className="figure num"><Money of={total} /></p>
          <ul>{rows.map((r) => <li key={r.symbol}>{token(r.symbol)}<p className="rows__name">{r.symbol}</p><p className="compare__value num"><strong><Money of={r.value} /></strong><span className="subtle">{r.symbol === 'cUSD' ? 'encrypted cash' : r.symbol === ASIDE ? 'in plans and orders' : <Units of={r.units} symbol={r.symbol} />}</span></p></li>)}</ul>
        </section>
        <section className="compare__side" data-theme="dark" aria-labelledby="theirs-title">
          <h2 id="theirs-title">Others see this.</h2>
          <p className="figure mono" title={session.address}>{shortAddress(session.address)}</p>
          <ul>{rows.map((r) => <li key={r.symbol}>{token(r.symbol)}<p className="rows__name">{findAsset(r.symbol) ? tokenName(r.symbol) : r.symbol}</p><p className="compare__value"><strong>encrypted</strong><span className="subtle mono" title={handle(r.symbol)}>{shortHandle(handle(r.symbol))}</span></p></li>)}</ul>
        </section>
      </div>
      <section className="card" aria-labelledby="record-title">
        <h2 id="record-title">Your public record</h2>
        <p className="subtle card__lede">People can follow what your address does. A code stands in for each amount, and {readers} can turn it back into a number.</p>
        {record.value.events.length ? (
          <ul className="rows rows--record">{events.map((e) => <li key={e.id}><p className="subtle num">{formatDay(e.date)}</p><p className="rows__name">{e.what}</p><p className={`subtle ${e.handle ? 'mono' : ''}`} title={e.handle}>{e.handle ? shortHandle(e.handle) : 'This is public'}</p></li>)}</ul>
        ) : <p className="subtle card__note">Your address has not done anything yet, so there is nothing to see.</p>}
        {record.value.events.length > events.length && <button type="button" className="btn btn--secondary btn--sm card__note" onClick={() => setWhole(true)}>Show all {record.value.events.length} events</button>}
      </section>
      <p className="subtle foot">Adding money is the one time an amount is public, because it happens before the money is encrypted.{data.preview ? ' This record is an example, so you will not find this address on BscScan.' : record.value.link && <> You can compare this with <a href={record.value.link} target="_blank" rel="noreferrer">what BscScan shows</a>.</>}</p>
    </div>
  );
}
