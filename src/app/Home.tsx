import { useCallback, useEffect, useRef, useState } from 'react';
import { Coin } from '../components/Coin';
import { Dialog } from '../components/Dialog';
import { Lock } from '../components/icons';
import { Token } from '../components/Phone';
import { formatUnits, formatUsd, worth } from '../data/amount';
import { data } from '../data/preview';
import type { Amount, Portfolio, Quote } from '../data/types';
import { assets, cash as cashAsset, percent } from '../lib/sample';
import { AddMoney } from './AddMoney';
import { HistoryChart } from './HistoryChart';
import { BusyButton, Problem } from './parts';
import { useTask } from './useTask';

const HIDE = 'bourse-hide';
const remember = (hide: boolean) => { try { localStorage.setItem(HIDE, hide ? '1' : ''); } catch { /* The choice then lasts until the page closes. */ } };
const wasHidden = () => { try { return localStorage.getItem(HIDE) === '1'; } catch { return false; } };

export function Home({ onPrivacy }: { onPrivacy: () => void }) {
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [hidden, setHidden] = useState(wasHidden);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState('');
  const opening = useTask();
  const claiming = useTask();
  const title = useRef<HTMLHeadingElement>(null);

  const refresh = useCallback(async () => {
    const [p, q] = await Promise.all([data.decryptPortfolio(), data.getQuotes()]);
    setPortfolio(p);
    setQuotes(q);
  }, []);
  const open = () => void opening.run(refresh);
  useEffect(() => { document.title = 'Your portfolio | Bourse'; title.current?.focus({ preventScroll: true }); open(); /* Runs once, when the screen opens. */ // eslint-disable-line
  }, []);
  useEffect(() => { if (!message) return; const t = setTimeout(() => setMessage(''), 6000); return () => clearTimeout(t); }, [message]);

  const money = (a: Amount) => (hidden ? '••••••' : formatUsd(a));
  const spoken = (a: Amount) => (hidden ? <><span aria-hidden="true">••••••</span><span className="sr-only">This amount is hidden.</span></> : money(a));
  const rows = (portfolio?.holdings ?? []).flatMap((h) => { const asset = assets.find((a) => a.symbol === h.symbol), quote = quotes[h.symbol]; return asset && quote ? [{ ...h, asset, quote, value: worth(h.units, quote.price) }] : []; });
  const shares = rows.reduce((sum, r) => sum + r.value, 0n);
  const claim = () => void claiming.run(async () => { const got = await data.claimDividends(); await refresh(); setMessage(`Your ${hidden ? 'dividend' : `${formatUsd(got)} dividend`} is now in your cash.`); });
  const example = () => void opening.run(async () => { await data.loadExample!(); await refresh(); });

  return (
    <main id="main" tabIndex={-1} className="container home">
      <header className="home__head">
        <div>
          <h1 ref={title} tabIndex={-1} className="home__title">Your portfolio is worth</h1>
          {portfolio ? <p className="home__total num">{spoken(shares + portfolio.cash)}</p> : <span className="skeleton home__total-wait" />}
          <button type="button" className="privacy" onClick={onPrivacy}><Lock width="16" height="16" />Only you can read this number.</button>
        </div>
        <div className="home__actions">
          <button type="button" className="btn btn--secondary" aria-pressed={hidden} onClick={() => { setHidden(!hidden); remember(!hidden); setMessage(''); }}>{hidden ? 'Show the amounts' : 'Hide the amounts'}</button>
          <button type="button" className="btn" onClick={() => setAdding(true)}>Add money</button>
        </div>
      </header>

      {!portfolio && opening.error ? (
        <section className="card home__failed"><Problem>{opening.error}</Problem><button type="button" className="btn btn--sm" onClick={open}>Decrypt my balances again</button></section>
      ) : !portfolio ? (
        <section className="card home__wait" aria-busy="true"><p role="status">Your balances are being decrypted on this device.</p>{[0, 1, 2, 3].map((i) => <div key={i} className="home__wait-row"><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div>)}</section>
      ) : (
        <div className="home__grid">
          <div className="home__main">
            {portfolio.history.length > 1 && (
              <section className="card" aria-labelledby="history-title">
                <h2 id="history-title">Your shares over the last {portfolio.history.length} days</h2>
                {hidden ? <p className="subtle">The chart is hidden along with your amounts.</p> : <HistoryChart points={portfolio.history} />}
              </section>
            )}
            <section className="card" aria-labelledby="holdings-title">
              <div className="home__cardhead"><h2 id="holdings-title">What you own</h2>{rows.length > 0 && <p className="subtle num">{hidden ? 'The total is hidden.' : `It is worth ${formatUsd(shares)}.`}</p>}</div>
              {rows.length ? (
                <ul className="holdings">{rows.map((r) => (
                  <li key={r.symbol}>
                    <Token mark={r.asset.mark} tone={r.asset.tone} ink={r.asset.ink} />
                    <div><p className="holdings__name">{r.symbol}</p><p className="subtle">{r.asset.name}, testnet mock</p></div>
                    <div className="holdings__price num"><p>{formatUsd(r.quote.price)}</p><p className={r.quote.change < 0 ? 'down' : 'up'}>{percent(r.quote.change)}<span className="sr-only"> today</span></p></div>
                    <div className="holdings__value num"><p>{spoken(r.value)}</p><p className="subtle">{hidden ? '••••' : formatUnits(r.units)} {r.symbol === 'T-bill fund' ? 'units' : 'shares'}</p></div>
                  </li>))}
                </ul>
              ) : (
                <div className="empty">
                  <Coin size={96} angle={0.5} rotate={-20} />
                  <h3>You have not bought anything yet.</h3>
                  <p className="subtle">Buying and selling come in the next version. Until then, you can fill this account with an example to see how it looks.</p>
                  {data.loadExample && <BusyButton type="button" className="btn btn--secondary btn--sm" busy={opening.busy} onClick={example}>Show an example portfolio</BusyButton>}
                  {opening.error && <Problem>{opening.error}</Problem>}
                </div>
              )}
            </section>
          </div>
          <div className="home__rest">
            <section className="card" aria-labelledby="cash-title">
              <div className="home__cardhead"><h2 id="cash-title">Cash</h2><Token mark={cashAsset.mark} tone={cashAsset.tone} /></div>
              <p className="home__figure num">{spoken(portfolio.cash)}</p>
              <p className="subtle">{portfolio.cash ? 'You hold it as cUSD, which is encrypted test money.' : 'You have no cash yet. Add some to get started.'}</p>
            </section>
            <section className="card" aria-labelledby="income-title">
              <h2 id="income-title">Income</h2>
              <p className="home__figure num">{spoken(portfolio.dividends.owed)}</p>
              <p className="subtle">{portfolio.dividends.owed ? 'This dividend is waiting for you to claim it.' : 'You have no dividends to claim right now.'}</p>
              {claiming.error && <Problem>{claiming.error}</Problem>}
              {portfolio.dividends.owed > 0n && <BusyButton type="button" className="btn btn--secondary btn--sm" busy={claiming.busy} onClick={claim}>{hidden ? 'Claim the dividend' : `Claim ${formatUsd(portfolio.dividends.owed)}`}</BusyButton>}
              <p className="home__line"><span>Received so far</span><span className="num">{spoken(portfolio.dividends.received)}</span></p>
            </section>
          </div>
        </div>
      )}
      <p className="home__foot subtle">Prices are examples and do not update.</p>

      <Dialog open={adding} onClose={() => setAdding(false)} title="Add test dollars to your cash." actions={null}>
        {adding && <AddMoney onDone={(amount) => { setAdding(false); void refresh().catch(() => setPortfolio(null)); setMessage(`${formatUsd(amount)} is now in your cash.`); }} />}
      </Dialog>
      <div className="toast" role="status" data-show={!!message}>{message}</div>
    </main>
  );
}
