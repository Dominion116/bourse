import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BatchScale, OrderCoin, Vault } from '../components/illustrations';
import { Check } from '../components/icons';
import { formatUsd } from '../data/amount';
import { data } from '../data';
import type { Account, Amount } from '../data/types';
import { AddMoney } from './AddMoney';
import { countries } from './countries';
import { BusyButton, Field, Problem } from './parts';
import { useTask } from './useTask';

const STEPS = ['Sign in', 'Verify identity', 'Add money'];

function Title({ children, focus }: { children: ReactNode; focus: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  // Move focus to the new title when the step changes, but not when the page first opens.
  useEffect(() => { if (first.current && focus === 'email') { first.current = false; return; } first.current = false; ref.current?.focus({ preventScroll: true }); scrollTo({ top: 0 }); }, [focus]);
  return <h1 ref={ref} tabIndex={-1} className="headline">{children}</h1>;
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [invalid, setInvalid] = useState('');
  const [note, setNote] = useState('');
  const task = useTask();
  const wallet = useTask();
  const tester = useTask();
  const input = useRef<HTMLInputElement>(null);

  const send = (again = false) => task.run(async () => { await data.sendCode(email.trim()); setSent(true); setCode(''); setNote(again ? 'We made a new code for you.' : ''); });
  const submitEmail = (e: FormEvent) => {
    e.preventDefault();
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    setInvalid(ok ? '' : 'Enter an email address that includes an @ sign and a domain.');
    if (ok) void send(); else input.current?.focus();
  };
  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    const ok = /^\d{6}$/.test(code);
    setInvalid(ok ? '' : 'Enter all six digits of the code.');
    setNote('');
    if (ok) void task.run(() => data.confirmCode(email.trim(), code)); else input.current?.focus();
  };

  const byTestUser = <>
    <BusyButton type="button" className="btn btn--secondary" aria-describedby="test-user" busy={tester.busy} onClick={() => void tester.run(() => data.useTestUser())}>Use a test account</BusyButton>
    <p id="test-user" className="field__help">We make a wallet for you straight away. You don’t need an email or a wallet of your own.</p>
    <p className="field__help">The wallet is kept only in this browser. If you clear the browser’s data, it is gone, so never send real money to it.</p>
    {tester.error && <Problem>{tester.error}</Problem>}
  </>;
  const byWallet = <>
    <BusyButton type="button" className={data.emailSignIn ? 'btn btn--secondary' : 'btn'} busy={wallet.busy} onClick={() => void wallet.run(() => data.connectWallet())}>{data.emailSignIn ? 'Use a wallet you already have' : 'Connect your wallet'}</BusyButton>
    {wallet.error && <Problem>{wallet.error}</Problem>}
  </>;
  if (!data.emailSignIn) return (
    <>
      <Title focus="email">Open your account with a wallet.</Title>
      <p>Bourse runs on BNB Chain’s test network. Your wallet will offer to add that network if it does not have it yet, and we send you a little test BNB for the network fees.</p>
      <div className="form">{byWallet}</div>
      <p className="or"><span>You can also try it first.</span></p>
      <div className="ways">{byTestUser}</div>
    </>
  );
  if (sent) return (
    <>
      <Title focus="code">Enter your six-digit code.</Title>
      <p>{data.preview ? <>This preview does not send email, so any six digits will work for <strong>{email.trim()}</strong>.</> : <>We sent it to <strong>{email.trim()}</strong>. It can take a minute to arrive.</>}</p>
      <form className="form" noValidate onSubmit={submitCode}>
        <Field key="code" ref={input} id="code" className="code num" label="Your code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} error={invalid} help={note} />
        {task.error && <Problem>{task.error}</Problem>}
        <BusyButton busy={task.busy}>Confirm this code</BusyButton>
      </form>
      <div className="form__links">
        <button type="button" className="textlink" onClick={() => void send(true)}>Send a new code</button>
        <button type="button" className="textlink" onClick={() => { setSent(false); setInvalid(''); task.setError(''); }}>Use a different email</button>
      </div>
    </>
  );
  return (
    <>
      <Title focus="email">Open your account.</Title>
      <p>You can use your email, or skip it and use a test account. We make a wallet for you either way, so there is nothing to install and no secret phrase to write down.</p>
      <form className="form" noValidate onSubmit={submitEmail}>
        <Field key="email" ref={input} id="email" label="Your email address" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} error={invalid} help={data.preview ? 'The preview keeps this in your browser and sends it nowhere.' : 'We only use it to sign you in.'} />
        {task.error && <Problem>{task.error}</Problem>}
        <BusyButton busy={task.busy}>Continue with email</BusyButton>
      </form>
      <p className="or"><span>You can also skip the email.</span></p>
      <div className="ways">{byTestUser}{byWallet}</div>
    </>
  );
}

const age = (iso: string) => { const b = new Date(`${iso}T00:00:00`), n = new Date(); return n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0); };

/** `renewing` says whether an earlier check has run out or is about to. */
export function Identity({ renewing, onDone }: { renewing?: 'late' | 'early'; onDone?: () => void }) {
  // A test account comes with made-up details, so that trying the app takes one step less.
  const invented = data.getAccount().session?.method === 'test';
  const [form, setForm] = useState(invented ? { name: 'Test Account', country: 'NG', birthDate: '1990-01-01' } : { name: '', country: '', birthDate: '' });
  const [errors, setErrors] = useState<Partial<typeof form>>({});
  const list = useMemo(countries, []);
  const task = useTask();
  const root = useRef<HTMLFormElement>(null);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const years = form.birthDate ? age(form.birthDate) : NaN;
    const next: typeof errors = {};
    if (form.name.trim().length < 2) next.name = 'Enter a full name.';
    if (!form.country) next.country = 'Choose a country from the list.';
    if (!(years >= 0 && years < 120)) next.birthDate = 'Enter a complete date of birth.';
    else if (years < 18) next.birthDate = 'You need to be at least 18 to open an account.';
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) { root.current?.querySelector<HTMLElement>(`#${first}`)?.focus(); return; }
    void task.run(async () => { await data.verifyIdentity(form); onDone?.(); });
  };

  return (
    <>
      <Title focus="identity">{renewing ? 'Confirm who you are again.' : 'Confirm who you are.'}</Title>
      <p>{renewing === 'early' ? 'You can renew your check before it runs out, and nothing else changes.' : renewing ? 'Your last check is no longer valid, and only verified people can hold stock tokens. Your balances are safe in the meantime.' : 'Only verified people can hold stock tokens.'} This check is a rehearsal that approves every adult, {invented ? 'and we filled in made-up details for you.' : 'so please use made-up details.'}{!data.preview && ' Only the approval is recorded onchain.'}</p>
      <form ref={root} className="form" noValidate onSubmit={submit}>
        <Field id="name" label="Full name" autoComplete="off" value={form.name} onChange={set('name')} error={errors.name} />
        <div className="field">
          <label htmlFor="country">Country where you live</label>
          <select id="country" value={form.country} onChange={set('country')} autoComplete="off" aria-invalid={!!errors.country} aria-describedby={errors.country && 'country-help'}>
            <option value="">Choose a country</option>
            {list.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
          {errors.country && <p id="country-help" className="field__help field__help--error">{errors.country}</p>}
        </div>
        <Field id="birthDate" label="Date of birth" type="date" autoComplete="off" max={new Date().toISOString().slice(0, 10)} value={form.birthDate} onChange={set('birthDate')} error={errors.birthDate} help={data.preview ? 'These details are dropped after the check and never saved.' : 'Your name stays in this browser. The country and date are checked and then dropped.'} />
        {task.error && <Problem>{task.error}</Problem>}
        <BusyButton busy={task.busy}>Verify my identity</BusyButton>
      </form>
      {renewing !== 'early' && <div className="form__links"><button type="button" className="textlink" onClick={() => void data.signOut()}>Sign out and start again</button></div>}
    </>
  );
}

function Money() {
  const [added, setAdded] = useState<Amount | null>(null);
  const [busy, setBusy] = useState(false);
  if (added !== null) return (
    <>
      <span className="done"><Check width="28" height="28" /></span>
      <Title focus="done">Your account is ready.</Title>
      <p>You have {formatUsd(added)} in test dollars. The balance is encrypted, and only you can read it.</p>
      <button type="button" className="btn" onClick={() => void data.finishOnboarding()}>Open my portfolio</button>
    </>
  );
  return (
    <>
      <Title focus="money">Add money to start with.</Title>
      <p>You get test dollars, so you can try everything without spending your own money.</p>
      <AddMoney onDone={setAdded} onBusy={setBusy} />
      {!busy && <div className="form__links"><button type="button" className="textlink" onClick={() => void data.finishOnboarding()}>I will add money later</button></div>}
    </>
  );
}

const SIDES = [
  { picture: <Vault key="v" />, line: 'Your balances are encrypted before they reach BNB Chain.' },
  { picture: <BatchScale key="s" />, line: 'Everyone who holds a stock token has passed the same check.' },
  { picture: <OrderCoin key="c" />, line: 'Your dollars become encrypted cash that only you can read.' },
];

export function Onboarding({ account }: { account: Account }) {
  const step = !account.session ? 0 : !account.verified ? 1 : 2;
  useEffect(() => { document.title = `${STEPS[step]} | Bourse`; }, [step]);
  return (
    <main id="main" tabIndex={-1} className="container onboard">
      <div className="onboard__form">
        <ol className="steps" aria-label="Opening your account">
          {STEPS.map((s, i) => <li key={s} data-state={i < step ? 'done' : i === step ? 'now' : 'next'} aria-current={i === step ? 'step' : undefined}><span>{s}</span>{i < step && <span className="sr-only"> is done.</span>}</li>)}
        </ol>
        <div className="onboard__body">{step === 0 ? <><SignIn /><p className="subtle legal">By opening an account, you agree to our <a href="/terms/">terms of service</a>. Our <a href="/privacy/">privacy policy</a> explains how we treat your information.</p></> : step === 1 ? <Identity renewing={account.onboarded ? 'late' : undefined} /> : <Money />}</div>
      </div>
      <aside className="onboard__side" aria-label="About this step">
        <div className="onboard__picture" key={step}>{SIDES[step].picture}</div>
        <p>{SIDES[step].line}</p>
      </aside>
    </main>
  );
}
