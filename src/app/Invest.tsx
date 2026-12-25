import { formatUsd, toNumber } from '../data/amount';
import { data } from '../data';
import { assets, linePath } from '../lib/sample';
import { Change, Row } from './Holdings';
import { AssetToken, Failed, Page, Waiting } from './parts';
import { href } from './router';
import { useLoad } from './store';

export function InvestPage() {
  const market = useLoad(async () => {
    const [quotes, histories] = await Promise.all([data.getQuotes(), Promise.all(assets.map((a) => data.getPriceHistory(a.symbol)))]);
    return assets.map((asset, i) => ({ asset, quote: quotes[asset.symbol], line: linePath(histories[i].slice(-30).map((p) => toNumber(p.value)), 100, 32) }));
  }, []);
  return (
    <Page tab="Invest" title="Choose what to invest in." lede="Everyone can see these prices. Nobody else can see how much you buy.">
      {market.error ? <Failed action="Load the prices again" onRetry={market.reload}>{market.error}</Failed> : !market.value ? <Waiting rows={4}>The prices are loading.</Waiting> : (
        <section className="card" aria-label="Everything you can buy">
          <ul className="holdings holdings--market">{market.value.map(({ asset, quote, line }) => (
            <li key={asset.symbol}><Row to={href('invest', asset.symbol)}>
              <AssetToken asset={asset} />
              <div><p className="holdings__name">{asset.symbol}</p><p className="subtle">{asset.name}, testnet mock</p></div>
              <svg className="holdings__line" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><path d={line} /></svg>
              <div className="holdings__value num"><p>{formatUsd(quote.price)}</p><p><Change value={quote.change} /></p></div>
            </Row></li>
          ))}</ul>
        </section>
      )}
      <p className="foot subtle">These are testnet copies of tokens that follow US stocks and Treasury bills. They have no real value{data.preview ? ', and the prices are examples' : '. The prices come from the real tokens on BNB Chain'}.</p>
    </Page>
  );
}
