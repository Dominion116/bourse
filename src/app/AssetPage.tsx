import { useEffect, useState } from 'react';
import { formatUsd, toNumber, worth } from '../data/amount';
import { data } from '../data';
import type { Side } from '../data/types';
import type { Asset } from '../lib/sample';
import { percent } from '../lib/sample';
import { HistoryChart } from './HistoryChart';
import { Change } from './Holdings';
import { LimitOrders } from './Limits';
import { OpenOrders } from './Orders';
import { AssetToken, Choices, Facts, Failed, Page, Ready, Waiting } from './parts';
import { href } from './router';
import { Money, Units, clock, formatMoment, heldUnits, useBatch, useBooks, useLoad, useNow, useReaders, useStore } from './store';

type Span = '7' | '30' | '90';

export function AssetPage({ asset }: { asset: Asset }) {
  const { openSheet, books } = useStore();
  const [span, setSpan] = useState<Span>('30');
  const market = useLoad(async () => { const [quotes, history] = await Promise.all([data.getQuotes(), data.getPriceHistory(asset.symbol)]); return { quote: quotes[asset.symbol], history }; }, [asset.symbol]);
  const points = market.value?.history.slice(-Number(span)) ?? [];
  const moved = points.length ? (toNumber(points[points.length - 1].value) / toNumber(points[0].value) - 1) * 100 : 0;
  useEffect(() => data.prepare(), []);
  const trade = (side: Side) => openSheet({ symbol: asset.symbol, side });
  const owns = !!books && heldUnits(books, asset.symbol) > 0n;
  return (
    <Page
      tab={asset.symbol}
      title={<span className="asset__title"><AssetToken asset={asset} />{asset.name}</span>}
      lede={`${asset.symbol} is a testnet mock.`}
      actions={<>
        {owns && <button type="button" className="btn btn--secondary" onClick={() => trade('sell')}>Sell {asset.symbol}</button>}
        <button type="button" className="btn" aria-disabled={!books} onClick={() => books && trade('buy')}>Buy {asset.symbol}</button>
      </>}
    >
      <div className="split-view">
        <div className="split-view__main">
          {market.error ? <Failed action="Load the price again" onRetry={market.reload}>{market.error}</Failed> : !market.value ? <Waiting>The price is loading.</Waiting> : (
            <section className="card" aria-labelledby="price-title">
              <div className="cardhead cardhead--wrap">
                <div><h2 id="price-title">Price for one {asset.symbol === 'T-bill fund' ? 'unit' : 'share'}</h2><p className="figure num">{formatUsd(market.value.quote.price)}</p><p className="num"><Change value={market.value.quote.change} />{market.value.quote.change !== null && <span className="subtle"> since yesterday</span>}</p></div>
                <Choices<Span> label="Length of the chart" options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} value={span} onChange={setSpan} />
              </div>
              <HistoryChart points={points} label={`Price of ${asset.symbol} by day`} say={(d, v) => `On ${d} the price was ${v}.`} column="Price" />
              <p className="subtle asset__moved num">The price moved {percent(moved)} over these {points.length} days. {data.preview ? 'Prices are public and are examples here.' : `This price is public${market.value.quote.updatedAt ? ` and was last updated on ${formatMoment(market.value.quote.updatedAt)}` : ''}.`}</p>
            </section>
          )}
          <OpenOrdersWhenReady symbol={asset.symbol} />
          <section className="card" aria-labelledby="about-title"><h2 id="about-title">About this {asset.symbol === 'T-bill fund' ? 'fund' : 'token'}</h2><p className="asset__about">{asset.about}</p></section>
        </div>
        <div className="split-view__rest">
          <Ready>{() => <Position asset={asset} />}</Ready>
          <Batches asset={asset} />
        </div>
      </div>
    </Page>
  );
}
const OpenOrdersWhenReady = ({ symbol }: { symbol: string }) => (useStore().books ? <><OpenOrders symbol={symbol} /><LimitOrders symbol={symbol} /></> : null);

function Position({ asset }: { asset: Asset }) {
  const books = useBooks();
  const readers = useReaders();
  const units = heldUnits(books, asset.symbol);
  return (
    <section className="card" aria-labelledby="position-title">
      <h2 id="position-title">Your position</h2>
      <p className="figure num"><Money of={worth(units, books.quotes[asset.symbol].price)} /></p>
      <p className="subtle num">{units ? <>You own <Units of={units} symbol={asset.symbol} />, and {readers} can see that.</> : `You do not own any ${asset.symbol} yet.`}</p>
      <a className="btn btn--secondary btn--sm" href={href('plans', 'new', asset.symbol)}>Buy it on a schedule</a>
    </section>
  );
}

function Batches({ asset }: { asset: Asset }) {
  const buy = useBatch(asset.symbol, 'buy'), sell = useBatch(asset.symbol, 'sell'), now = useNow();
  const line = (b: typeof buy) => (!b ? 'Loading' : b.closesAt === null ? 'Nobody is in it yet' : `${b.investors} in it, ${b.closesAt > now ? `${clock(b.closesAt - now)} left` : 'ready to settle'}`);
  return (
    <section className="card" aria-labelledby="batches-title">
      <h2 id="batches-title">Open batches</h2>
      <p className="subtle">Orders are traded together, so the amounts blend into one public total.</p>
      <Facts rows={[['Buyers', line(buy)], ['Sellers', line(sell)]]} />
    </section>
  );
}
