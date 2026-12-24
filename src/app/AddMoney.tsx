import { useRef, useState, type FormEvent } from 'react';
import { Check } from '../components/icons';
import { formatUsd, parseUsd, toNumber } from '../data/amount';
import { data } from '../data/preview';
import type { Amount, FundingStep } from '../data/types';
import { BusyButton, Field, Problem } from './parts';
import { useTask } from './useTask';

const PRESETS = [250, 500, 1000];
const STEPS: [FundingStep, string][] = [
  ['sending', 'Test dollars are sent to your account.'],
  ['encrypting', 'Your new balance is encrypted.'],
  ['gas', 'A little tBNB arrives to cover network fees.'],
];

export function AddMoney({ onDone, onBusy }: { onDone: (amount: Amount) => void; onBusy?: (busy: boolean) => void }) {
  const [text, setText] = useState('500');
  const [invalid, setInvalid] = useState('');
  const [step, setStep] = useState<FundingStep | null>(null);
  const task = useTask();
  const input = useRef<HTMLInputElement>(null);
  const amount = parseUsd(text);
  const limit = formatUsd(data.fundingLimit).replace('.00', '');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = !amount ? 'Enter an amount above zero, such as 500 or 249.50.' : amount > data.fundingLimit ? `You can add up to ${limit} at a time.` : '';
    setInvalid(problem);
    if (problem) { input.current?.focus(); return; }
    void task.run(async () => {
      onBusy?.(true);
      try { await data.addMoney(amount!, setStep); onDone(amount!); } finally { setStep(null); onBusy?.(false); }
    });
  };

  const at = STEPS.findIndex(([id]) => id === step);
  if (task.busy) {
    return (
      <ol className="progress" role="status" aria-label="Adding money">
        {STEPS.map(([id, label], i) => <li key={id} data-state={i < at ? 'done' : i === at ? 'now' : 'next'}><span className="progress__dot">{i < at ? <Check width="14" height="14" /> : i === at ? <span className="spinner" /> : null}</span>{label}</li>)}
      </ol>
    );
  }
  return (
    <form className="form" noValidate onSubmit={submit}>
      <div className="presets" role="group" aria-label="Common amounts">
        {PRESETS.map((n) => <button key={n} type="button" aria-pressed={!!amount && toNumber(amount) === n} onClick={() => { setText(String(n)); setInvalid(''); }}>${n.toLocaleString('en-US')}</button>)}
      </div>
      <Field ref={input} id="amount" label="Amount in test dollars" prefix="$" inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} error={invalid} help={`You can add up to ${limit} at a time. Test dollars have no real value.`} />
      {task.error && <Problem>{task.error}</Problem>}
      <BusyButton busy={false}>{amount && amount <= data.fundingLimit ? `Add ${formatUsd(amount).replace('.00', '')}` : 'Add this amount'}</BusyButton>
    </form>
  );
}
