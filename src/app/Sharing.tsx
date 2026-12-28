import { useRef, useState, type FormEvent } from 'react';
import { Dialog } from '../components/Dialog';
import { formatUsd, worth } from '../data/amount';
import { data } from '../data';
import type { Client } from '../data/types';
import { cash as cashAsset } from '../lib/sample';
import { Holdings } from './Holdings';
import { AssetToken, BusyButton, Empty, Facts, Failed, Field, Page, Problem, Waiting, Warning } from './parts';
import { href } from './router';
import { formatDay, shortAddress, useLoad, useStore } from './store';
import { useTask } from './useTask';

const PERSON = { mark: 'person', tone: '#b8bff0', ink: '#0b0b0b' };

export function SharingPage({ clients }: { clients: boolean }) {
  return (
    <Page tab={clients ? 'Your clients' : 'Sharing'} title={clients ? 'People who share with you.' : 'Share with one accountant.'} lede={clients ? 'If you are an accountant, your clients appear here once they enter your address.' : 'Nobody can read your account unless you add them here yourself.'}>
      <nav className="tabs" aria-label="Sharing"><a href={href('sharing')} aria-current={clients ? undefined : 'page'}>Your accountant</a><a href={href('sharing', 'clients')} aria-current={clients ? 'page' : undefined}>Your clients</a></nav>
      {clients ? <Clients /> : <Accountant />}
    </Page>
  );
}

function Accountant() {
  const { say, refresh } = useStore();
  const now = useLoad(() => data.getAccountant(), []);
  const [address, setAddress] = useState('');
  const [invalid, setInvalid] = useState('');
  const [asking, setAsking] = useState<'share' | 'stop' | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const task = useTask();
  const close = () => { setAsking(null); task.setError(''); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const ok = /^0x[0-9a-f]{40}$/i.test(address.trim());
    setInvalid(ok ? '' : 'Enter the whole address. It starts with 0x and has 42 characters.');
    if (ok) setAsking('share'); else input.current?.focus();
  };
  const share = (who = address.trim()) => void task.run(async () => { await data.shareWith(who); now.reload(); void refresh(); setAsking(null); setAddress(''); say('Your accountant can now read your account.'); });
  const stop = () => void task.run(async () => { await data.stopSharing(); now.reload(); void refresh(); setAsking(null); say('You have stopped sharing.'); });
  const short = shortAddress(address.trim());
  if (now.error) return <Failed action="Check again" onRetry={now.reload}>{now.error}</Failed>;
  if (now.value === undefined) return <Waiting rows={1}>We are checking who can read your account.</Waiting>;
  return (
    <div className="split-view">
      <div className="split-view__main">
        {now.value ? (
          <section className="card" aria-labelledby="who-title">
            <h2 id="who-title">This person can read your account</h2>
            <div className="person"><AssetToken asset={PERSON} /><div><p className="mono person__address">{now.value.address}</p><p className="subtle">You added them on {formatDay(now.value.since)}.</p></div></div>
            {now.value.partial && <Warning><p>The last change stopped halfway, so they can only read part of your account.</p><BusyButton type="button" className="btn btn--secondary btn--sm card__note" busy={task.busy && !asking} onClick={() => share(now.value!.address)}>Share the rest</BusyButton></Warning>}
            {task.error && !asking && <Problem>{task.error}</Problem>}
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => setAsking('stop')}>Stop sharing</button>
          </section>
        ) : (
          <section className="card" aria-labelledby="add-title">
            <h2 id="add-title">Nobody can read your account right now</h2>
            <form className="form card__note" noValidate onSubmit={submit}>
              <Field ref={input} id="accountant" className="mono" label="Your accountant’s address" placeholder="0x…" autoComplete="off" spellCheck={false} autoCapitalize="off" value={address} onChange={(e) => { setAddress(e.target.value); setInvalid(''); }} error={invalid} help="Ask them to copy it from the account menu in their own Bourse account." />
              <button type="submit" className="btn">Share with this address</button>
            </form>
          </section>
        )}
      </div>
      <div className="split-view__rest">
        <section className="card" aria-labelledby="scope-title">
          <h2 id="scope-title">What an accountant can do</h2>
          <ul className="plain-list card__note"><li>They can read your balances, your dividends and the size of your orders.</li><li>They cannot buy, sell or move anything.</li><li>They cannot add anybody else.</li><li>They can see money that goes into or out of your plans, but not how a plan is set up.</li><li>They cannot read the price of a limit order.</li></ul>
        </section>
      </div>
      <Dialog open={asking === 'share'} onClose={close} title={`Let ${short} read your account?`} actions={<><button type="button" className="btn btn--secondary" onClick={close}>Keep it private</button><BusyButton type="button" busy={task.busy} onClick={() => share()}>Share my account</BusyButton></>}>
        <p>They will be able to read your balances, dividends and order sizes. You can stop at any time, but you cannot take back what they have already been able to read.</p>
        {!data.preview && <p className="subtle">This takes five short steps, because your cash and each of the four assets are shared separately.</p>}
        {task.error && <div className="card__note"><Problem>{task.error}</Problem></div>}
      </Dialog>
      <Dialog open={asking === 'stop'} onClose={close} title="Stop sharing your account?" actions={<><button type="button" className="btn btn--secondary" onClick={close}>Keep sharing</button><BusyButton type="button" busy={task.busy} onClick={stop}>Stop sharing</BusyButton></>}>
        <p>They will not be able to read anything new. A balance they can already read stays readable to them until it next changes, and they may have saved older numbers.</p>
        {task.error && <div className="card__note"><Problem>{task.error}</Problem></div>}
      </Dialog>
    </div>
  );
}

function Clients() {
  const list = useLoad(() => data.getClients(), []);
  const task = useTask();
  const example = () => void task.run(async () => { await data.loadExampleClients!(); list.reload(); });
  if (list.error) return <Failed action="Load your clients again" onRetry={list.reload}>{list.error}</Failed>;
  if (!list.value) return <Waiting>Your clients are loading.</Waiting>;
  return (
    <section className="card" aria-label="Your clients">
      {list.value.length ? <ul className="rows rows--orders">{list.value.map((c) => <ClientRow key={c.address} client={c} />)}</ul> : (
        <Empty level="h2" title="Nobody is sharing with you yet." action={data.loadExampleClients && <BusyButton type="button" className="btn btn--secondary btn--sm" busy={task.busy} onClick={example}>Show two example clients</BusyButton>}>Give your clients the address from your account menu. They stay in control and can remove you at any time.</Empty>
      )}
    </section>
  );
}
const ClientRow = ({ client }: { client: Client }) => (
  <li><AssetToken asset={PERSON} /><div><p className="rows__name mono">{shortAddress(client.address)}</p><p className="subtle">They have shared since {formatDay(client.since)}.</p></div><a className="btn btn--secondary btn--sm" href={href('sharing', 'clients', client.address)}>Open account<span className="sr-only"> of {shortAddress(client.address)}</span></a></li>
);

export function ClientPage({ address }: { address: string }) {
  const client = useLoad(async () => { const [books, quotes] = await Promise.all([data.decryptClient(address), data.getQuotes()]); return { books, quotes }; }, [address]);
  const v = client.value;
  const shares = v ? v.books.holdings.reduce((sum, h) => sum + worth(h.units, v.quotes[h.symbol].price), 0n) : 0n;
  return (
    <Page tab="Client" title={<>The account of <span className="client__name">{shortAddress(address)}</span></>} lede="You can read this account because its owner shares it with you. You cannot change anything in it." actions={<a className="btn btn--secondary" href={href('sharing', 'clients')}>Back to your clients</a>}>
      {client.error ? <Failed action="Try to open it again" onRetry={client.reload}>{client.error}</Failed> : !v ? <Waiting>This account is being decrypted on your device.</Waiting> : (
        <div className="split-view">
          <div className="split-view__main"><section className="card" aria-labelledby="client-holdings"><div className="cardhead"><h2 id="client-holdings">What they own</h2><p className="subtle num">It is worth {formatUsd(shares)}.</p></div><Holdings holdings={v.books.holdings} quotes={v.quotes} /></section></div>
          <div className="split-view__rest">
            <section className="card" aria-labelledby="client-cash"><div className="cardhead"><h2 id="client-cash">Cash</h2><AssetToken asset={cashAsset} /></div><p className="figure num">{formatUsd(v.books.cash)}</p></section>
            <section className="card" aria-labelledby="client-income"><h2 id="client-income">Income</h2><Facts rows={[[data.preview ? 'Received so far' : 'Received since they shared', formatUsd(v.books.received)], ['Not claimed yet', formatUsd(v.books.owed)]]} /></section>
          </div>
        </div>
      )}
    </Page>
  );
}
