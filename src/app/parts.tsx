import { useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { Coin } from '../components/Coin';
import { Alert, Check } from '../components/icons';
import { Token } from '../components/Phone';
import type { Asset } from '../lib/sample';
import { useStore } from './store';

export function BusyButton({ busy, children, className = 'btn', ...rest }: { busy: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="submit" className={className} aria-busy={busy} {...rest}>{busy && <span className="spinner" />}{children}</button>;
}

export function Problem({ children }: { children: ReactNode }) {
  return <p className="problem" role="alert"><Alert />{children}</p>;
}
export function Warning({ children }: { children: ReactNode }) {
  return <div className="problem problem--warning"><Alert /><div>{children}</div></div>;
}

type FieldProps = { id: string; label: string; help?: ReactNode; error?: string; prefix?: string; ref?: Ref<HTMLInputElement> } & InputHTMLAttributes<HTMLInputElement>;
export function Field({ id, label, help, error, prefix, ref, ...input }: FieldProps) {
  const describe = error || help ? `${id}-help` : undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className={prefix ? 'field__prefixed' : undefined} data-prefix={prefix}>
        <input ref={ref} id={id} aria-invalid={!!error} aria-describedby={describe} {...input} />
      </div>
      {describe && <p id={describe} className={`field__help ${error ? 'field__help--error' : ''}`}>{error || help}</p>}
    </div>
  );
}

export function Choices<T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (value: T) => void }) {
  return <div className="segmented" role="group" aria-label={label}>{options.map(([id, text]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}</div>;
}

/** Every screen starts with this. It names the tab, returns to the top and moves focus to the title. */
export function Page({ title, tab, lede, actions, children }: { title: ReactNode; tab: string; lede?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { document.title = `${tab} | Bourse`; }, [tab]);
  useEffect(() => { scrollTo({ top: 0, behavior: 'instant' }); heading.current?.focus({ preventScroll: true }); }, []);
  return (
    <main id="main" tabIndex={-1} className="page">
      <header className="page__head">
        <div className="page__intro"><h1 ref={heading} tabIndex={-1} className="headline">{title}</h1>{lede && <p className="subtle">{lede}</p>}</div>
        {actions && <div className="page__actions">{actions}</div>}
      </header>
      {children}
    </main>
  );
}

export function Failed({ children, action, onRetry }: { children: ReactNode; action: string; onRetry: () => void }) {
  return <section className="card failed"><Problem>{children}</Problem><button type="button" className="btn btn--sm" onClick={onRetry}>{action}</button></section>;
}
export function Waiting({ children, rows = 3 }: { children: ReactNode; rows?: number }) {
  return <section className="card waiting" aria-busy="true"><p role="status">{children}</p>{Array.from({ length: rows }, (_, i) => <div key={i} className="waiting__row"><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div>)}</section>;
}
/** Shows its children once the balances are decrypted, and the loading or error state until then. */
export function Ready({ children }: { children: () => ReactNode }) {
  const { books, error, retry } = useStore();
  if (books) return <>{children()}</>;
  return error ? <Failed action="Decrypt my balances again" onRetry={retry}>{error}</Failed> : <Waiting>Your balances are being decrypted on this device.</Waiting>;
}

export function Empty({ title, children, action, level: Heading = 'h3' }: { title: string; children: ReactNode; action?: ReactNode; level?: 'h2' | 'h3' }) {
  return <div className="empty"><Coin size={96} angle={0.5} rotate={-20} /><Heading>{title}</Heading><p className="subtle">{children}</p>{action}</div>;
}

export const AssetToken = ({ asset }: { asset: Pick<Asset, 'mark' | 'tone' | 'ink'> }) => <Token mark={asset.mark} tone={asset.tone} ink={asset.ink} />;

export function Steps<T extends string>({ label, steps, at }: { label: string; steps: [T, string][]; at: T | null }) {
  const now = steps.findIndex(([id]) => id === at);
  return (
    <ol className="progress" role="status" aria-label={label}>
      {steps.map(([id, text], i) => <li key={id} data-state={i < now ? 'done' : i === now ? 'now' : 'next'}><span className="progress__dot">{i < now ? <Check width="14" height="14" /> : i === now ? <span className="spinner" /> : null}</span>{text}</li>)}
    </ol>
  );
}
export function Facts({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return <dl className="facts-list">{rows.map(([term, value], i) => <div key={i}><dt>{term}</dt><dd className="num">{value}</dd></div>)}</dl>;
}
