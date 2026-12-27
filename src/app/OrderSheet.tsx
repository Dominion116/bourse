import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Dialog } from '../components/Dialog';
import { formatUnits, formatUsd, parseAmount, plain, toAmount, worth } from '../data/amount';
import { data } from '../data';
import type { Batch, Order, OrderStep, SettleStep, Side } from '../data/types';
import type { Asset } from '../lib/sample';
import { LimitForm } from './Limits';
import { BusyButton, Choices, Facts, Field, Problem, Steps, Warning } from './parts';
import { clock, findAsset, heldUnits, unitName, useBatch, useBooks, useNow, useReaders, useStore } from './store';
import { useTask } from './useTask';

const { minInvestors, spread } = data.rules;
const NUMBER = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
const people = (n: number) => `${NUMBER[n] ?? n} other ${n === 1 ? 'investor is' : 'investors are'}`;
const ordering: [OrderStep, string][] = [['encrypting', `Your amount is encrypted on this device.${data.preview ? '' : ' This can take up to a minute.'}`], ['joining', 'Your order joins the batch.']];
const settling: [SettleStep, string][] = [['closing', 'The batch closes to new orders.'], ['decrypting', 'Its total is decrypted, but no single order is.'], ['swapping', 'The whole batch is traded at one price.']];

/** One sheet carries an order from the amount to the claim. Closing it never cancels anything. */
export function OrderSheet() {
  const { sheet, openSheet, books } = useStore();
  const [side, setSide] = useState<Side>('buy');
  const [when, setWhen] = useState<When>('now');
  useEffect(() => { if (sheet && 'side' in sheet) { setSide(sheet.side); setWhen('now'); } }, [sheet]);
  const order = sheet && 'orderId' in sheet ? books?.orders.find((o) => o.id === sheet.orderId) : undefined;
  const asset = sheet && findAsset('symbol' in sheet ? sheet.symbol : order?.symbol);
  const title = !asset ? '' : !order ? `${side === 'buy' ? 'Buy' : 'Sell'} ${asset.name}`
    : order.state === 'canceled' ? 'This batch was canceled.' : order.state === 'waiting' ? 'Your order is in the batch.' : order.state === 'ready' ? 'Your order has settled.' : order.side === 'buy' ? `Your ${unitName(order.symbol)} have arrived.` : 'Your cash has arrived.';
  const close = () => openSheet(null);
  return (
    <Dialog open={!!asset && !!books} onClose={close} title={title} actions={null}>
      {asset && books && (order ? <Progress key={order.id} order={order} asset={asset} onClose={close} /> : <Ticket key={asset.symbol} asset={asset} side={side} setSide={setSide} when={when} setWhen={setWhen} onPlaced={(o) => openSheet({ orderId: o.id })} onWaiting={close} />)}
    </Dialog>
  );
}

type When = 'now' | 'limit';
type TicketProps = { asset: Asset; side: Side; setSide: (side: Side) => void; when: When; setWhen: (when: When) => void; onPlaced: (order: Order) => void; onWaiting: () => void };
/** Chooses the side and the kind of order. */
function Ticket({ asset, side, setSide, when, setWhen, onPlaced, onWaiting }: TicketProps) {
  const books = useBooks();
  const [busy, setBusy] = useState(false);
  const have = side === 'buy' ? books.portfolio.cash : heldUnits(books, asset.symbol);
  return (
    <div className="form">
      {!busy && <Choices<Side> label="What you want to do" options={[['buy', 'Buy'], ['sell', 'Sell']]} value={side} onChange={setSide} />}
      {!have ? <p>{side === 'buy' ? 'You have no cash yet. Add test money from your portfolio, and then come back.' : `You do not own any ${asset.symbol}, so there is nothing to sell.`}</p> : (
        <>
          {!busy && <Choices<When> label="When to trade" options={[['now', "At today's price"], ['limit', 'At a price I set']]} value={when} onChange={setWhen} />}
          {when === 'now' ? <Market key={side} asset={asset} side={side} onPlaced={onPlaced} onBusy={setBusy} /> : <LimitForm key={side} asset={asset} side={side} onDone={onWaiting} onBusy={setBusy} />}
        </>
      )}
    </div>
  );
}

function Market({ asset, side, onPlaced, onBusy }: { asset: Asset; side: Side; onPlaced: (order: Order) => void; onBusy: (busy: boolean) => void }) {
  const books = useBooks();
  const { refresh } = useStore();
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState('');
  const [step, setStep] = useState<OrderStep | null>(null);
  const [holding, setHolding] = useState(false);
  const task = useTask();
  const input = useRef<HTMLInputElement>(null);
  const batch = useBatch(asset.symbol, side);
  const buying = side === 'buy', name = unitName(asset.symbol);
  const price = books.quotes[asset.symbol].price;
  const have = buying ? books.portfolio.cash : heldUnits(books, asset.symbol);
  const amount = parseAmount(text, buying ? 2 : 6);
  const rate = worth(price, toAmount(buying ? 1 + spread : 1 - spread));
  const alone = !!batch && batch.investors === (batch.joined ? 1 : 0);
  // Waiting ends by itself when somebody joins this batch or a later one.
  useEffect(() => { if (holding && !alone) setHolding(false); }, [holding, alone]);
  const found = useRef(false);
  if (holding) found.current = true;

  const check = () => {
    const problem = !amount ? (buying ? 'Enter dollars and cents above zero, such as 100 or 49.50.' : `Enter how many ${name} to sell, such as 1 or 0.25.`)
      : amount > have ? (buying ? `You have ${formatUsd(have)} in cash.` : `You have ${formatUnits(have)} ${unitName(asset.symbol, have)}.`) : '';
    setInvalid(problem);
    if (problem) input.current?.focus();
    return !problem;
  };
  const place = () => {
    if (!check() || !batch) return;
    onBusy(true);
    void task.run(async () => {
      try {
        const order = await data.placeOrder({ symbol: asset.symbol, side, amount: amount!, batchId: batch.id }, setStep);
        await refresh();
        onPlaced(order);
      } finally { setStep(null); onBusy(false); }
    });
  };
  const submit = (e: FormEvent) => { e.preventDefault(); if (!alone) place(); else if (check()) setHolding(true); };

  if (task.busy) return <Steps label="Placing your order" steps={ordering} at={step} />;
  const presets: [string, string][] = buying ? [['$50', '50'], ['$100', '100'], ['$250', '250']] : [['A quarter', plain(have / 4n)], ['Half', plain(have / 2n)], ['All of it', plain(have)]];
  const label = amount ? (buying ? `Buy ${formatUsd(amount).replace('.00', '')} of ${asset.symbol}` : `Sell ${formatUnits(amount)} ${unitName(asset.symbol, amount)}`) : buying ? `Buy ${asset.symbol}` : `Sell ${asset.symbol}`;
  return (
    <form className="form" noValidate onSubmit={submit}>
      <div className="presets" role="group" aria-label="Common amounts">{presets.map(([t, v]) => <button key={t} type="button" aria-pressed={text === v} onClick={() => { setText(v); setInvalid(''); }}>{t}</button>)}</div>
      <Field ref={input} id="order-amount" label={buying ? 'Amount in dollars' : `Number of ${name}`} prefix={buying ? '$' : undefined} inputMode="decimal" autoComplete="off" value={text} onChange={(e) => { setText(e.target.value); setInvalid(''); }} error={invalid} help={buying ? `You have ${formatUsd(have)} in cash.` : `You have ${formatUnits(have)} ${unitName(asset.symbol, have)}.`} />
      <Facts rows={[
        [`Price today, ${buying ? 'plus' : 'minus'} the ${spread * 100}% spread`, formatUsd(rate)],
        ['You receive about', !amount ? 'Enter an amount first' : buying ? `${formatUnits((amount * 1_000_000n) / rate)} ${name}` : formatUsd(worth(amount, rate))],
      ]} />
      <BatchBox batch={batch} />
      {alone && !holding && <Warning><strong>You would be alone in this batch.</strong> A batch total becomes public when it settles, so everyone would see the size of your order.</Warning>}
      {holding && <p className="note" role="status"><span className="spinner" />Nothing has been sent. We are watching for another investor in this batch and the ones after it.</p>}
      {!alone && found.current && batch && <p className="note note--good" role="status">Somebody else has joined, so you can place your order now.</p>}
      {task.error && <Problem>{task.error}</Problem>}
      <div className="stack">
        {holding ? <button type="button" className="btn btn--secondary" onClick={() => { setHolding(false); found.current = false; }}>Stop waiting</button>
          : alone ? <><BusyButton busy={false}>Wait for another investor</BusyButton><button type="button" className="btn btn--secondary" onClick={place}>Join on my own anyway</button></>
          : <BusyButton busy={!batch}>{label}</BusyButton>}
      </div>
      <p className="field__help">An order cannot be taken back once it has joined a batch.</p>
    </form>
  );
}

function BatchBox({ batch }: { batch: Batch | null }) {
  const now = useNow();
  if (!batch) return <div className="batch" aria-busy="true"><span className="skeleton" /></div>;
  const others = batch.investors - (batch.joined ? 1 : 0);
  return (
    <div className="batch">
      <Seats filled={batch.investors} />
      <p>{people(others)} in this batch{batch.joined ? ', and so are you' : ''}.</p>
      <p className="subtle num">{batch.closesAt === null ? `It stays open for ${clock(data.rules.windowMs)} from the first order.` : batch.closesAt > now ? `It stays open for ${clock(batch.closesAt - now)}.` : 'Its time is up, but you can join until somebody settles it.'}</p>
    </div>
  );
}
/** Three seats, because three investors are enough for a batch to settle early. */
const Seats = ({ filled }: { filled: number }) => <span className="seats" aria-hidden="true">{Array.from({ length: Math.max(minInvestors, Math.min(filled, 5)) }, (_, i) => <i key={i} data-on={i < filled} />)}</span>;

function Progress({ order, asset, onClose }: { order: Order; asset: Asset; onClose: () => void }) {
  const { refresh, say } = useStore();
  const readers = useReaders();
  const batch = useBatch(order.symbol, order.side, order.batchId);
  const now = useNow();
  const [step, setStep] = useState<SettleStep | null>(null);
  const task = useTask();
  const buying = order.side === 'buy';
  const put = buying ? formatUsd(order.amount) : `${formatUnits(order.amount)} ${unitName(order.symbol, order.amount)}`;
  const get = order.fill === undefined ? '' : buying ? `${formatUnits(order.fill)} ${unitName(order.symbol, order.fill)}` : formatUsd(order.fill);
  // Somebody else can settle the batch while this sheet is open.
  const settledElsewhere = order.state === 'waiting' && (batch?.state === 'settled' || batch?.state === 'canceled') && !task.busy;
  useEffect(() => { if (settledElsewhere) void refresh(); }, [settledElsewhere, refresh]);

  if (step) return <Steps label="Settling the batch" steps={settling} at={step} />;
  const settle = () => void task.run(async () => { try { await data.settleBatch(order.batchId, setStep); await refresh(); } finally { setStep(null); } });
  const claim = () => void task.run(async () => { await data.claimOrder(order.id); await refresh(); });

  if (order.state === 'canceled') return (
    <div className="form">
      <p>The batch could not trade within an hour, so nothing was {buying ? 'bought' : 'sold'}. Your {put} {!buying && order.amount !== 1_000_000n ? 'are' : 'is'} still yours, and you can take {!buying && order.amount !== 1_000_000n ? 'them' : 'it'} back now.</p>
      {task.error && <Problem>{task.error}</Problem>}
      <BusyButton type="button" busy={task.busy} onClick={() => void task.run(async () => { await data.claimOrder(order.id); await refresh(); say('It is back in your account.'); onClose(); })}>Take {!buying && order.amount !== 1_000_000n ? 'them' : 'it'} back</BusyButton>
    </div>
  );
  if (order.state === 'waiting') {
    if (!batch) return <div className="batch" aria-busy="true"><span className="skeleton" /></div>;
    // A batch that was closed but not traded yet can be finished by anyone, so it counts as ready.
    const open = batch.state === 'open' && (batch.closesAt === null || now < batch.closesAt), ready = !open || batch.investors >= minInvestors, alone = batch.investors === 1;
    return (
      <div className="form">
        <Facts rows={[[buying ? 'You put in' : 'You are selling', put], ['Investors in the batch', batch.investors], ['Time left', open && batch.closesAt !== null ? clock(batch.closesAt - now) : 'The window has ended']]} />
        <Seats filled={batch.investors} />
        <p>{!ready ? 'It can settle as soon as three investors have joined or the time runs out.' : open ? 'Enough investors have joined, so anyone can settle this batch now.' : 'Anyone can settle this batch now.'} You can also close this and come back, because Bourse settles waiting batches for you.</p>
        {alone && <Warning>You are still the only investor here. {open ? 'If nobody else joins, everyone will see the size of your order when it settles.' : 'Everyone will see the size of your order when it settles.'}</Warning>}
        {task.error && <Problem>{task.error}</Problem>}
        <div className="stack">
          {ready && <button type="button" className="btn" onClick={settle}>Settle now</button>}
          <button type="button" className={`btn ${ready ? 'btn--secondary' : ''}`} onClick={onClose}>Come back later</button>
        </div>
      </div>
    );
  }
  const total = batch?.total;
  const done = order.state === 'claimed';
  return (
    <div className="form">
      <p>{done ? `${get} ${buying && order.fill === 1_000_000n ? 'is' : buying ? 'are' : 'is'} now in your account, and ${readers} can see that number.` : `${get} ${buying ? 'are' : 'is'} waiting for you. Claim ${buying ? 'them' : 'it'} to finish the order.`}</p>
      <Facts rows={[
        [buying ? 'You put in' : 'You sold', put], ['Price for everyone in the batch', formatUsd(order.price!)],
        ...(total ? [['The batch total, which is public', buying ? formatUsd(total) : `${formatUnits(total)} ${unitName(order.symbol, total)}`] as [string, string]] : []),
      ]} />
      {task.error && <Problem>{task.error}</Problem>}
      {done ? <button type="button" className="btn" onClick={onClose}>Close this order</button> : <BusyButton type="button" busy={task.busy} onClick={claim}>Claim {buying ? `your ${unitName(asset.symbol)}` : get}</BusyButton>}
    </div>
  );
}
