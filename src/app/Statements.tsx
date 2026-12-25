import { useMemo, useState } from 'react';
import { data } from '../data';
import { isoDay } from '../data/prices';
import { assets } from '../lib/sample';
import { Choices, Failed, Field, Page, Problem, Ready, Waiting } from './parts';
import { HEADINGS, buildStatement, toCsv, type Parts } from './statement';
import { useBooks, useLoad, useStore } from './store';

type Period = 'month' | 'last' | 'year' | 'all' | 'own';
const PERIODS: [Period, string][] = [['month', 'This month'], ['last', 'Last month'], ['year', 'This year'], ['all', 'Everything'], ['own', 'Other dates']];
const PARTS: [keyof Parts, string][] = [['trades', 'Include trades'], ['dividends', 'Include dividends'], ['money', 'Include money you moved'], ['holdings', 'Include holdings on the last day']];

export function StatementsPage() {
  return (
    <Page tab="Statements" title="Export a statement." lede="The file is built on this device from amounts that are decrypted here. We never receive a copy of it.">
      <Ready>{() => <Builder />}</Ready>
    </Page>
  );
}

function Builder() {
  const books = useBooks();
  const { hidden, setHidden, say } = useStore();
  const today = isoDay(Date.now());
  const opened = books.activity.length ? isoDay(books.activity[books.activity.length - 1].date) : today;
  const [period, setPeriod] = useState<Period>('all');
  const [own, setOwn] = useState({ from: opened, to: today });
  const [parts, setParts] = useState<Parts>({ trades: true, dividends: true, money: false, holdings: true });
  const prices = useLoad(async () => Object.fromEntries(await Promise.all(assets.map(async (a) => [a.symbol, await data.getPriceHistory(a.symbol)] as const))), []);
  const n = new Date();
  const span = {
    month: { from: isoDay(new Date(n.getFullYear(), n.getMonth(), 1).getTime()), to: today },
    last: { from: isoDay(new Date(n.getFullYear(), n.getMonth() - 1, 1).getTime()), to: isoDay(new Date(n.getFullYear(), n.getMonth(), 0).getTime()) },
    year: { from: `${n.getFullYear()}-01-01`, to: today }, all: { from: opened, to: today }, own,
  }[period];
  const invalid = period !== 'own' ? '' : !own.from || !own.to ? 'Enter both dates.' : own.from > own.to ? 'The first day has to come before the last day.' : own.to > today ? 'The last day cannot be in the future.' : '';
  const { from, to } = span;
  const lines = useMemo(() => (prices.value && !invalid ? buildStatement(books, prices.value, from, to, parts) : []), [books, prices.value, from, to, parts, invalid]);

  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(lines)], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `bourse-statement-${from}-to-${to}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    say('Your statement is in your downloads.');
  };
  if (prices.error) return <Failed action="Load the prices again" onRetry={prices.reload}>{prices.error}</Failed>;
  if (!prices.value) return <Waiting>The prices for your statement are loading.</Waiting>;
  return (
    <div className="stack stack--wide">
      <section className="card statement-form" aria-label="What to export">
        <div className="form">
          <Choices<Period> label="Period" options={PERIODS} value={period} onChange={setPeriod} />
          {period === 'own' && <div className="two"><Field id="from" type="date" label="First day" max={today} value={own.from} onChange={(e) => setOwn({ ...own, from: e.target.value })} /><Field id="to" type="date" label="Last day" max={today} value={own.to} onChange={(e) => setOwn({ ...own, to: e.target.value })} /></div>}
          {invalid && <Problem>{invalid}</Problem>}
        </div>
        <div className="statement-form__parts">{PARTS.map(([id, label]) => <label key={id} className="switch"><input type="checkbox" role="switch" checked={parts[id]} onChange={(e) => setParts({ ...parts, [id]: e.target.checked })} /><span className="switch__track" />{label}</label>)}</div>
      </section>
      <section className="card" aria-labelledby="preview-title">
        <div className="cardhead cardhead--wrap"><h2 id="preview-title">{lines.length ? `Your statement has ${lines.length} ${lines.length === 1 ? 'line' : 'lines'}` : 'This statement is empty'}</h2><button type="button" className="btn btn--sm" aria-disabled={!lines.length} onClick={() => lines.length && download()}>Download the CSV file</button></div>
        {!lines.length ? <p className="subtle card__note">{invalid ? 'Choose valid dates to see it here.' : 'Nothing in your account matches these choices. Try a longer period.'}</p>
          : hidden ? <div className="card__note stack"><p className="subtle">The lines are hidden along with your amounts. The file will still contain them.</p><button type="button" className="btn btn--secondary btn--sm fit" onClick={() => setHidden(false)}>Show the amounts</button></div> : (
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Lines in this statement"><table className="table table--statement"><thead><tr>{HEADINGS.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{lines.map((l, i) => <tr key={i}>{l.map((c, j) => <td key={j} data-label={HEADINGS[j]} className="num">{c}</td>)}</tr>)}</tbody></table></div>
          )}
      </section>
      <p className="subtle foot">These are testnet records{data.preview && ' with example prices'}, so please do not use them for a tax return.</p>
    </div>
  );
}
