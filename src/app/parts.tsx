import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, Ref } from 'react';
import { Alert } from '../components/icons';

export function BusyButton({ busy, children, className = 'btn', ...rest }: { busy: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="submit" className={className} aria-busy={busy} {...rest}>{busy && <span className="spinner" />}{children}</button>;
}

export function Problem({ children }: { children: ReactNode }) {
  return <p className="problem" role="alert"><Alert />{children}</p>;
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
