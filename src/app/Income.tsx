import { formatUsd } from '../data/amount';
import { data } from '../data';
import { ClaimDividends } from './Home';
import { AssetToken, BusyButton, Empty, Failed, Page, Problem, Ready, Waiting } from './parts';
import { href } from './router';
import { Money, findAsset, formatDay, useBooks, useLoad, useStore } from './store';
import { useTask } from './useTask';

export function IncomePage() {
  return (
    <Page tab="Income" title="Your dividends." lede="The dividend for each share is announced publicly. What it adds up to for you is encrypted.">
      <Ready>{() => <Income />}</Ready>
    </Page>
  );
}

function Income() {
  const { portfolio: { dividends, holdings }, activity } = useBooks();
  const { refresh } = useStore();
  const declared = useLoad(() => data.getDividends(), []);
  const task = useTask();
  const paid = activity.filter((a) => a.kind === 'dividend');
  const announce = () => void task.run(async () => { await data.announceTestDividend(); await refresh(); declared.reload(); });
  const example = <>
    <BusyButton type="button" className="btn btn--secondary btn--sm" busy={task.busy} onClick={announce}>Announce {data.preview ? 'an example' : 'a test'} dividend</BusyButton>
    {task.error && <Problem>{task.error}</Problem>}
  </>;
  return (
    <div className="split-view split-view--lead">
      <div className="split-view__main">
        <section className="card" aria-labelledby="owed-title">
          <h2 id="owed-title">Waiting for you</h2>
          {dividends.bySymbol.length ? (
            <ul className="rows">{dividends.bySymbol.map((d) => { const asset = findAsset(d.symbol)!; return <li key={d.symbol}><AssetToken asset={asset} /><div><p className="rows__name">{d.symbol}</p><p className="subtle">{asset.name}</p></div><p className="rows__value num"><Money of={d.owed} /></p></li>; })}</ul>
          ) : (
            <Empty title="You have nothing to claim right now." action={holdings.length ? example : <a className="btn btn--sm" href={href('invest')}>Choose something to buy</a>}>
              {holdings.length ? 'NVIDIA and Apple shares earn a dividend each time one is announced. ' + (data.preview ? 'You can announce an example here to see how a claim works.' : 'You can announce a test dividend here, which goes to everyone who holds the shares.') : 'Shares of NVIDIA and Apple pay a dividend to whoever holds them. You do not own any shares yet.'}
            </Empty>
          )}
        </section>
        <section className="card" aria-labelledby="declared-title">
          <h2 id="declared-title">What was announced</h2>
          {declared.error ? <Failed action="Load the announcements again" onRetry={declared.reload}>{declared.error}</Failed> : !declared.value ? <Waiting>The announcements are loading.</Waiting> : !declared.value.length ? <p className="subtle card__note">{data.preview ? 'No dividend has been announced since you opened this account.' : 'No dividend has been announced yet.'}</p> : (
            <table className="table"><thead><tr><th scope="col">Token</th><th scope="col">Date</th><th scope="col">For each share</th></tr></thead><tbody>{declared.value.map((d, i) => <tr key={i}><th scope="row">{d.symbol}</th><td className="num">{formatDay(d.date)}</td><td className="num">{formatUsd(d.rate)}</td></tr>)}</tbody></table>
          )}
        </section>
        <section className="card" aria-labelledby="bill-title"><h2 id="bill-title">The T-bill fund is different</h2><p className="subtle card__note">It pays no dividends. Its price rises a little every day instead, so the income is already part of what it is worth.</p></section>
      </div>
      <div className="split-view__rest">
        <section className="card" aria-labelledby="claim-title">
          <h2 id="claim-title">Ready to claim</h2>
          <p className="figure num"><Money of={dividends.owed} /></p>
          <p className="subtle">{dividends.owed ? 'It goes into your cash, and it does not expire.' : 'New dividends will add up here.'}</p>
          <ClaimDividends />
        </section>
        <section className="card" aria-labelledby="paid-title">
          <h2 id="paid-title">Received so far</h2>
          <p className="figure num"><Money of={dividends.received} /></p>
          <p className="subtle">{paid.length ? `The last payment was on ${formatDay(paid[0].date)}.` : 'You have not claimed a dividend yet.'}</p>
        </section>
      </div>
    </div>
  );
}
