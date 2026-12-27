import { useState } from 'react';
import { Dialog } from '../components/Dialog';
import { Lock } from '../components/icons';
import { formatUsd, worth } from '../data/amount';
import { data } from '../data';
import { cash as cashAsset } from '../lib/sample';
import { AddMoney } from './AddMoney';
import { HistoryChart } from './HistoryChart';
import { Holdings } from './Holdings';
import { LimitOrders } from './Limits';
import { OpenOrders, unfinished } from './Orders';
import { AssetToken, BusyButton, Empty, Page, Problem, Ready, Warning } from './parts';
import { href } from './router';
import { Money, formatDay, orderWorth, useAccount, useBooks, useStore } from './store';
import { useTask } from './useTask';

export function Home() {
  const { books, error, hidden, setHidden, refresh, say, showPrivacy } = useStore();
  const [adding, setAdding] = useState(false);
  const { runsOut } = useAccount();
  let total = 0n;
  if (books) {
    const { portfolio, quotes, orders, plans } = books;
    total = portfolio.cash + portfolio.holdings.reduce((sum, h) => sum + worth(h.units, quotes[h.symbol].price), 0n)
      + unfinished(orders).reduce((sum, o) => sum + orderWorth(o, quotes), 0n) + plans.reduce((sum, p) => sum + p.remaining, 0n);
  }
  return (
    <Page
      tab="Your portfolio"
      title={<><span className="home__title">Your portfolio is worth</span>{books ? <span className="home__total num"><Money of={total} /></span> : error ? null : <span className="skeleton home__total-wait" />}</>}
      lede={<button type="button" className="privacy" onClick={showPrivacy}><Lock width="16" height="16" />{books?.shared ? 'Only you and your accountant can read this number.' : 'Only you can read this number.'}</button>}
      actions={<>
        <button type="button" className="btn btn--secondary" aria-pressed={hidden} onClick={() => setHidden(!hidden)}>{hidden ? 'Show the amounts' : 'Hide the amounts'}</button>
        <button type="button" className="btn" onClick={() => setAdding(true)}>Add money</button>
      </>}
    >
      {runsOut && <Warning><strong>Your identity check runs out on {formatDay(runsOut)}.</strong> After that you cannot buy or sell until you renew it. <a href={href('identity')}>Renew it now</a></Warning>}
      <Ready>{() => <Overview />}</Ready>
      <p className="foot subtle">{data.preview ? 'Prices are examples and do not update.' : 'These are testnet copies with no real value. Their prices follow the real tokens on BNB Chain.'}</p>
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add test dollars to your cash." actions={null}>
        {adding && <AddMoney onDone={(amount) => { setAdding(false); void refresh(); say(hidden ? 'Your test dollars are now in your cash.' : `${formatUsd(amount)} is now in your cash.`); }} />}
      </Dialog>
    </Page>
  );
}

function Overview() {
  const { portfolio, quotes, orders, plans } = useBooks();
  const { refresh, hidden } = useStore();
  const opening = useTask();
  const { cash, holdings, dividends, history } = portfolio;
  const shares = holdings.reduce((sum, h) => sum + worth(h.units, quotes[h.symbol].price), 0n);
  const ordered = unfinished(orders).reduce((sum, o) => sum + orderWorth(o, quotes), 0n);
  const planned = plans.reduce((sum, p) => sum + p.remaining, 0n);
  const example = () => void opening.run(async () => { await data.loadExample!(); await refresh(); });
  return (
    <div className="split-view">
      <div className="split-view__main">
        <OpenOrders />
        <LimitOrders />
        {history.length > 1 && (
          <section className="card" aria-labelledby="history-title">
            <h2 id="history-title">Your shares over the last {history.length} days</h2>
            {hidden ? <p className="subtle">The chart is hidden along with your amounts.</p> : <HistoryChart points={history} label="Worth of your shares by day" say={(d, v) => `On ${d} your shares were worth ${v}.`} />}
            {!hidden && <p className="subtle card__lede">Buying and selling moves this line too, not only prices.</p>}
          </section>
        )}
        <section className="card" aria-labelledby="holdings-title">
          <div className="cardhead"><h2 id="holdings-title">What you own</h2>{holdings.length > 0 && <p className="subtle num">{hidden ? 'The total is hidden.' : `It is worth ${formatUsd(shares)}.`}</p>}</div>
          {holdings.length ? <Holdings holdings={holdings} quotes={quotes} linked /> : (
            <Empty title="You do not own anything yet." action={<div className="empty__actions">
              <a className="btn btn--sm" href={href('invest')}>Choose something to buy</a>
              {data.loadExample && <BusyButton type="button" className="btn btn--secondary btn--sm" busy={opening.busy} onClick={example}>Show an example portfolio</BusyButton>}
            </div>}>Your first order appears here once it settles and you claim it.{data.loadExample && ' You can also fill this account with an example to see how it looks.'}</Empty>
          )}
          {opening.error && <Problem>{opening.error}</Problem>}
        </section>
      </div>
      <div className="split-view__rest">
        <section className="card" aria-labelledby="cash-title">
          <div className="cardhead"><h2 id="cash-title">Cash</h2><AssetToken asset={cashAsset} /></div>
          <p className="figure num"><Money of={cash} /></p>
          <p className="subtle">{cash ? 'You hold it as cUSD, which is encrypted test money.' : 'You have no cash to spend right now.'}</p>
          {ordered > 0n && <p className="line"><span>In open orders</span><span className="num"><Money of={ordered} /></span></p>}
          {planned > 0n && <p className="line"><span>Set aside in plans</span><span className="num"><Money of={planned} /></span></p>}
        </section>
        <section className="card" aria-labelledby="income-title">
          <h2 id="income-title">Income</h2>
          <p className="figure num"><Money of={dividends.owed} /></p>
          <p className="subtle">{dividends.owed ? 'This dividend is waiting for you to claim it.' : 'You have no dividends to claim right now.'}</p>
          <ClaimDividends />
          <p className="line"><span>Received so far</span><span className="num"><Money of={dividends.received} /></span></p>
        </section>
      </div>
    </div>
  );
}

export function ClaimDividends() {
  const { portfolio: { dividends } } = useBooks();
  const { refresh, say, hidden } = useStore();
  const task = useTask();
  const claim = () => void task.run(async () => { const got = await data.claimDividends(); await refresh(); say(`Your ${hidden ? 'dividend' : `${formatUsd(got)} dividend`} is now in your cash.`); });
  return (
    <>
      {task.error && <Problem>{task.error}</Problem>}
      {dividends.owed > 0n && <BusyButton type="button" className="btn btn--sm" busy={task.busy} onClick={claim}>{hidden ? 'Claim the dividend' : `Claim ${formatUsd(dividends.owed)}`}</BusyButton>}
    </>
  );
}
