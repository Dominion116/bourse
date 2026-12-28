import { useRef, useState, type FormEvent } from 'react';
import { Dialog } from '../components/Dialog';
import { formatUnits, formatUsd, parseAmount, parseUsd, plain, reached, toAmount, worth } from '../data/amount';
import { data } from '../data';
import type { LimitOrder, LimitStep, Side } from '../data/types';
import type { Asset } from '../lib/sample';
import { AssetToken, BusyButton, Choices, Facts, Field, Problem, Steps, Warning } from './parts';
import { Money, Units, findAsset, formatDay, formatMoment, heldUnits, unitName, useBatch, useBooks, useStore } from './store';
import { useTask } from './useTask';

const steps: [LimitStep, string][] = [
  ['encrypting', `Your price and amount are encrypted on this device.${data.preview ? '' : ' This can take up to a minute.'}`],
  ['allowing', 'You allow Bourse to place this order later.'],
  ['saving', 'Your limit order is saved.'],
];
type Life = '1' | '7' | '30';
const LIFE: [Life, string][] = [['1', 'For one day'], ['7', 'For one week'], ['30', 'For 30 days']];

/** The part of an order ticket for a price that has not come yet. The ticket above it chooses the side. */
export function LimitForm({ asset, side, onDone, onBusy }: { asset: Asset; side: Side; onDone: () => void; onBusy: (busy: boolean) => void }) {
  const books = useBooks();
  const { refresh, say } = useStore();
  const [amountText, setAmount] = useState('');
  const [limitText, setLimit] = useState('');
  const [life, setLife] = useState<Life>('7');
  const [errors, setErrors] = useState<{ amount?: string; limit?: string }>({});
  const [step, setStep] = useState<LimitStep | null>(null);
  const root = useRef<HTMLFormElement>(null);
  const task = useTask();
  const buying = side === 'buy', name = unitName(asset.symbol), price = books.quotes[asset.symbol].price;
  const have = buying ? books.portfolio.cash : heldUnits(books, asset.symbol);
  const youHave = buying ? `You have ${formatUsd(have)} in cash.` : `You have ${formatUnits(have)} ${unitName(asset.symbol, have)}.`;
  const amount = parseAmount(amountText, buying ? 2 : 6), limit = parseUsd(limitText);
  const at = (percent: number) => plain((worth(price, toAmount(1 + (buying ? -percent : percent) / 100)) / 10_000n) * 10_000n);
  const presets = [2, 5, 10].map((p) => [`${p}% ${buying ? 'lower' : 'higher'}`, at(p)] as const);
  const now = !!limit && reached(side, limit, price);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!amount) next.amount = buying ? 'Enter dollars and cents above zero, such as 100 or 49.50.' : `Enter how many ${name} to sell, such as 1 or 0.25.`;
    else if (amount > have) next.amount = youHave;
    if (!limit) next.limit = 'Enter a price in dollars and cents, such as 150 or 149.50.';
    setErrors(next);
    if (next.amount || next.limit) { root.current?.querySelector<HTMLElement>(next.amount ? '#limit-amount' : '#limit-price')?.focus(); return; }
    onBusy(true);
    void task.run(async () => {
      try {
        await data.createLimit({ symbol: asset.symbol, side, limit: limit!, amount: amount!, days: Number(life) }, setStep);
        await refresh();
        onDone();
        say(`Your limit order for ${asset.symbol} is waiting for its price.`);
      } finally { setStep(null); onBusy(false); }
    });
  };
  if (task.busy) return <Steps label="Creating your limit order" steps={steps} at={step} />;
  return (
    <form ref={root} className="form" noValidate onSubmit={submit}>
      <Field id="limit-amount" label={buying ? 'Amount in dollars' : `Number of ${name}`} prefix={buying ? '$' : undefined} inputMode="decimal" autoComplete="off" value={amountText} onChange={(e) => { setAmount(e.target.value); setErrors({}); }} error={errors.amount} help={youHave} />
      <Field id="limit-price" label={buying ? `Buy when one ${unitName(asset.symbol, 1_000_000n)} costs this or less` : `Sell when one ${unitName(asset.symbol, 1_000_000n)} is worth this or more`} prefix="$" inputMode="decimal" autoComplete="off" value={limitText} onChange={(e) => { setLimit(e.target.value); setErrors({}); }} error={errors.limit} help={`The price is ${formatUsd(price)} now.`} />
      <div className="presets" role="group" aria-label="Common prices">{presets.map(([t, v]) => <button key={t} type="button" aria-pressed={limitText === v} onClick={() => { setLimit(v); setErrors({}); }}>{t}</button>)}</div>
      <Choices<Life> label="How long the order waits" options={LIFE} value={life} onChange={setLife} />
      <p className="note">{now ? `The price is already ${buying ? 'at or below' : 'at or above'} your limit, so this order is placed at its next check.` : `Your ${buying ? 'cash stays' : `${name} stay`} in your account until the price gets there.`} The order then joins a batch and trades at the price when that batch settles, which can differ a little from your limit.</p>
      {task.error && <Problem>{task.error}</Problem>}
      <BusyButton busy={false}>Create this limit order</BusyButton>
      <p className="field__help">Only you can read the price. If you share your account, your accountant can read the size once the order is placed. People can see that you have a limit order to {side} {asset.symbol}, and when it ends.</p>
    </form>
  );
}

const BADGE = { waiting: ['Waiting', 'badge'], placed: ['Placed', 'badge badge--success'], expired: ['Expired', 'badge badge--warning'] } as const;

function Card({ order }: { order: LimitOrder }) {
  const { refresh, say } = useStore();
  const { quotes } = useBooks();
  const [dialog, setDialog] = useState<'check' | 'end' | null>(null);
  const task = useTask();
  const { symbol, side, state, checked } = order, asset = findAsset(symbol)!, waiting = state === 'waiting';
  const open = (next: typeof dialog) => () => { task.setError(''); setDialog(next); };
  const end = () => void task.run(async () => { await data.endLimit(order.id); await refresh(); say(`Your limit order for ${symbol} is removed.`); });
  return (
    <section className="card plan" aria-label={`A limit order to ${side} ${symbol}`}>
      <div className="plan__head"><AssetToken asset={asset} /><div><h3>{side === 'buy' ? 'Buy' : 'Sell'} {symbol}</h3><p className="subtle">{side === 'buy' ? 'At your price or lower' : 'At your price or higher'}</p></div><span className={BADGE[state][1]}>{BADGE[state][0]}</span></div>
      <Facts rows={[
        ['Your price', <Money of={order.limit} />], ['Price now', formatUsd(quotes[symbol].price)],
        ['Amount', side === 'buy' ? <Money of={order.amount} /> : <Units of={order.amount} symbol={symbol} />],
        ['Last check', checked ? `${formatMoment(checked.at)}, at ${formatUsd(checked.price)}` : 'Not yet'],
        ['Last day', formatDay(order.expiry)],
      ]} />
      {state === 'placed' && <p className="subtle card__lede">The price was right, so this order joined a batch. You can follow it with your other orders, or in your activity once you have claimed it.</p>}
      {state === 'expired' && <p className="subtle card__lede">The price did not get there in time, so nothing was traded.</p>}
      <div className="plan__actions">
        {waiting && <button type="button" className="btn btn--sm" onClick={open('check')}>Check it now</button>}
        <button type="button" className={`btn btn--sm ${waiting ? 'btn--ghost' : 'btn--secondary'}`} onClick={open('end')}>Remove</button>
      </div>
      <Dialog open={dialog === 'check'} onClose={() => setDialog(null)} title="Check this order against the price now?" actions={null}>{dialog === 'check' && <Check order={order} onDone={() => setDialog(null)} />}</Dialog>
      <Dialog open={dialog === 'end'} onClose={() => setDialog(null)} title="Remove this limit order?" actions={<><button type="button" className="btn btn--secondary" onClick={() => setDialog(null)}>Keep it</button><BusyButton type="button" busy={task.busy} onClick={end}>Remove this order</BusyButton></>}>
        <p>{waiting ? 'It stops waiting, and your balance does not change.' : state === 'placed' ? 'This only clears it from your list. What it traded is not affected.' : 'This only clears it from your list.'} People can see that you removed it, but not whether it had traded.</p>
        {task.error && <div className="card__note"><Problem>{task.error}</Problem></div>}
      </Dialog>
    </section>
  );
}

/** Every check joins a batch, even when the price is wrong, so being alone matters here too. */
function Check({ order, onDone }: { order: LimitOrder; onDone: () => void }) {
  const { refresh, say } = useStore();
  const { symbol, side } = order;
  const batch = useBatch(symbol, side);
  const task = useTask();
  const alone = !!batch && batch.investors === (batch.joined ? 1 : 0);
  const check = () => void task.run(async () => {
    const result = await data.checkLimit(order.id);
    await refresh();
    say(result === 'placed' ? `The price is right, so your ${symbol} order has joined a batch.` : result === 'waiting' ? `The price has not reached your limit, so your ${symbol} order is still waiting.` : `The price is right, but you have too little ${side === 'buy' ? 'cash' : symbol} for this order. It is still waiting.`);
    onDone();
  });
  return (
    <div className="form">
      <p>Bourse does this for you after the price changes, so you only need it if you do not want to wait. If the price is not right, the order joins the batch with an encrypted zero, which looks the same from outside.</p>
      {alone && <Warning><strong>You would be alone in this batch.</strong> If nobody else joins, its total shows whether your order was placed, and how large it was.</Warning>}
      {task.error && <Problem>{task.error}</Problem>}
      <BusyButton type="button" busy={task.busy || !batch} onClick={check}>{alone ? 'Check it on my own anyway' : 'Check it now'}</BusyButton>
    </div>
  );
}

/** Limit orders that have not been removed. It takes no space when there are none. */
export function LimitOrders({ symbol }: { symbol?: string }) {
  const limits = useBooks().limits.filter((l) => !symbol || l.symbol === symbol);
  if (!limits.length) return null;
  return (
    <section aria-labelledby="limits-title" className="stack">
      <h2 id="limits-title">Your limit orders</h2>
      <ul className="cards">{limits.map((l) => <li key={l.id}><Card order={l} /></li>)}</ul>
    </section>
  );
}
