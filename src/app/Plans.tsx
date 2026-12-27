import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Dialog } from '../components/Dialog';
import { formatUsd, parseUsd } from '../data/amount';
import { data } from '../data';
import type { Every, Plan } from '../data/types';
import { assets } from '../lib/sample';
import { LimitOrders } from './Limits';
import { OpenOrders } from './Orders';
import { AssetToken, BusyButton, Choices, Empty, Facts, Field, Page, Problem, Ready } from './parts';
import { go, href } from './router';
import { Money, findAsset, formatDay, useBooks, useStore } from './store';
import { useTask } from './useTask';

const EVERY: [Every, string][] = [['week', 'Every week'], ['fortnight', 'Every two weeks'], ['month', data.preview ? 'Every month' : 'Every 30 days']];
const often = (every: Every) => EVERY.find(([id]) => id === every)![1].toLowerCase();
/** The last purchase can be a smaller one, so the count rounds up. */
const runs = (budget: bigint, amount: bigint) => Number((budget + amount - 1n) / amount);
/** Encryption is real work for this device, so the wait gets a reason. */
const Encrypting = ({ busy }: { busy: boolean }) => (busy && !data.preview ? <p className="note" role="status">Your amounts are being encrypted on this device. This can take up to a minute.</p> : null);
const times = (n: number) => (n === 0 ? 'no more purchases' : n === 1 ? 'one purchase' : `${n} purchases`);

/** The address decides whether the form is open, so an asset page can link straight to it. */
export function PlansPage({ symbol }: { symbol?: string }) {
  const { books } = useStore();
  useEffect(() => data.prepare(), []);
  return (
    <Page tab="Plans" title="Invest on a schedule." lede="A plan buys the same amount again and again. The amount and the budget are encrypted, and people can only see when it runs." actions={!!books?.plans.length && <a className="btn" href={href('plans', 'new')}>Create a plan</a>}>
      <Ready>{() => <Plans symbol={symbol} />}</Ready>
    </Page>
  );
}

function Plans({ symbol }: { symbol?: string }) {
  const { plans } = useBooks();
  return (
    <div className="stack stack--wide">
      <OpenOrders />
      {plans.length ? <ul className="cards">{plans.map((p) => <li key={p.id}><Card plan={p} /></li>)}</ul> : (
        <section className="card"><Empty title="You do not have a plan yet." action={<a className="btn btn--sm" href={href('plans', 'new')}>Create a plan</a>}>Pick something to buy, how much and how often. You can pause it or take your money back at any time.</Empty></section>
      )}
      <LimitOrders />
      <Dialog open={symbol !== undefined} onClose={() => go('plans')} title="Create a plan." actions={null}>{symbol !== undefined && <Create symbol={symbol} />}</Dialog>
    </div>
  );
}

function Card({ plan }: { plan: Plan }) {
  const { refresh, say, hidden } = useStore();
  const [dialog, setDialog] = useState<'money' | 'end' | null>(null);
  const task = useTask();
  const asset = findAsset(plan.symbol)!;
  const empty = plan.remaining === 0n;
  const pause = () => void task.run(async () => { await data.setPlanPaused(plan.id, !plan.paused); await refresh(); say(plan.paused ? `Your ${plan.symbol} plan is running again.` : `Your ${plan.symbol} plan is paused.`); });
  const end = () => void task.run(async () => { const back = await data.endPlan(plan.id); await refresh(); say(back && !hidden ? `Your plan has ended, and ${formatUsd(back)} is back in your cash.` : 'Your plan has ended.'); });
  return (
    <section className="card plan" aria-label={`${plan.symbol} ${often(plan.every)}`}>
      <div className="plan__head"><AssetToken asset={asset} /><div><h2>{plan.symbol}</h2><p className="subtle">{EVERY.find(([id]) => id === plan.every)![1]}</p></div>{empty ? <span className="badge badge--warning">Out of money</span> : <span className={`badge ${plan.paused ? '' : 'badge--success'}`}>{plan.paused ? 'Paused' : 'Running'}</span>}</div>
      <Facts rows={[
        ['Each purchase', <Money of={plan.amount} />], ['Budget left', <Money of={plan.remaining} />],
        ['Next purchase', plan.paused ? 'When you resume it' : empty ? 'When you add money' : formatDay(plan.nextRun)],
        ['It can still make', hidden ? 'This is hidden' : times(runs(plan.remaining, plan.amount))],
      ]} />
      {task.error && !dialog && <Problem>{task.error}</Problem>}
      <div className="plan__actions">
        <button type="button" className="btn btn--sm" onClick={() => setDialog('money')}>Add money</button>
        <BusyButton type="button" className="btn btn--secondary btn--sm" busy={task.busy && !dialog} onClick={pause}>{plan.paused ? 'Resume' : 'Pause'}</BusyButton>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => { task.setError(''); setDialog('end'); }}>End plan</button>
      </div>
      <Dialog open={dialog === 'money'} onClose={() => setDialog(null)} title={`Add money to your ${plan.symbol} plan.`} actions={null}>{dialog === 'money' && <TopUp plan={plan} onDone={() => setDialog(null)} />}</Dialog>
      <Dialog open={dialog === 'end'} onClose={() => setDialog(null)} title={`End your ${plan.symbol} plan?`} actions={<><button type="button" className="btn btn--secondary" onClick={() => setDialog(null)}>Keep the plan</button><BusyButton type="button" busy={task.busy} onClick={end}>End this plan</BusyButton></>}>
        <p>{empty ? 'There is no money left in it, so nothing needs to be returned.' : <>The <Money of={plan.remaining} /> that it has not spent goes back to your cash.</>} Everything it already bought stays yours.</p>
        {task.error && dialog === 'end' && <div className="card__note"><Problem>{task.error}</Problem></div>}
      </Dialog>
    </section>
  );
}

function TopUp({ plan, onDone }: { plan: Plan; onDone: () => void }) {
  const { portfolio: { cash } } = useBooks();
  const { refresh, say } = useStore();
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const task = useTask();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const amount = parseUsd(text);
    const problem = !amount ? 'Enter dollars and cents above zero, such as 100 or 49.50.' : amount > cash ? `You have ${formatUsd(cash)} in cash.` : '';
    setInvalid(problem);
    if (problem) { input.current?.focus(); return; }
    void task.run(async () => { await data.topUpPlan(plan.id, amount!); await refresh(); say(`Your ${plan.symbol} plan has more money.`); onDone(); });
  };
  return (
    <form className="form" noValidate onSubmit={submit}>
      <Field ref={input} id="top-up" label="Amount in dollars" prefix="$" inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} error={invalid} help={`You have ${formatUsd(cash)} in cash. You can take back what the plan has not spent.`} />
      {task.error && <Problem>{task.error}</Problem>}
      <Encrypting busy={task.busy} />
      <BusyButton busy={task.busy}>Add money to the plan</BusyButton>
    </form>
  );
}

function Create({ symbol }: { symbol: string }) {
  const { portfolio: { cash } } = useBooks();
  const { refresh, say } = useStore();
  const [form, setForm] = useState({ symbol: findAsset(symbol)?.symbol ?? assets[0].symbol, amount: '50', budget: '200' });
  const [every, setEvery] = useState<Every>('week');
  const [errors, setErrors] = useState<{ amount?: string; budget?: string }>({});
  const root = useRef<HTMLFormElement>(null);
  const task = useTask();
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => { setForm({ ...form, [key]: e.target.value }); setErrors({}); };
  const amount = parseUsd(form.amount), budget = parseUsd(form.budget);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!amount) next.amount = 'Enter an amount above zero, such as 50.';
    if (!budget) next.budget = 'Enter an amount above zero, such as 200.';
    else if (budget > cash) next.budget = `You have ${formatUsd(cash)} in cash.`;
    else if (amount && budget < amount) next.budget = 'The budget needs to cover at least one purchase.';
    setErrors(next);
    if (next.amount || next.budget) { root.current?.querySelector<HTMLElement>(next.amount ? '#plan-amount' : '#plan-budget')?.focus(); return; }
    void task.run(async () => {
      await data.createPlan({ symbol: form.symbol, every, amount: amount!, budget: budget! });
      await refresh();
      go('plans');
      say('Your plan is running, and its first purchase has joined a batch.');
    });
  };
  if (!cash) return <div className="form"><p>A plan needs a budget, and you have no cash yet. Add test money from your portfolio first.</p><a className="btn" href={href()}>Go to your portfolio</a></div>;
  return (
    <form ref={root} className="form" noValidate onSubmit={submit}>
      <div className="field"><label htmlFor="plan-asset">What it buys</label><select id="plan-asset" value={form.symbol} onChange={set('symbol')}>{assets.map((a) => <option key={a.symbol} value={a.symbol}>{a.symbol}, {a.name}</option>)}</select></div>
      <Choices<Every> label="How often it buys" options={EVERY} value={every} onChange={setEvery} />
      <Field id="plan-amount" label="Each purchase in dollars" prefix="$" inputMode="decimal" autoComplete="off" value={form.amount} onChange={set('amount')} error={errors.amount} />
      <Field id="plan-budget" label="Total budget in dollars" prefix="$" inputMode="decimal" autoComplete="off" value={form.budget} onChange={set('budget')} error={errors.budget} help={`It moves out of your cash now. You have ${formatUsd(cash)}.`} />
      {amount && budget && budget >= amount && <p className="note num">This covers {times(runs(budget, amount))}. The first one joins a batch right away, and the plan never spends more than its budget.</p>}
      {task.error && <Problem>{task.error}</Problem>}
      <Encrypting busy={task.busy} />
      <BusyButton busy={task.busy}>Start this plan</BusyButton>
    </form>
  );
}
