import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Close } from './icons';

export function Dialog({ open, onClose, title, children, actions, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; actions: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
    if (!open) ref.current?.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`dialog ${wide ? 'dialog--wide' : ''}`} aria-labelledby={id} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="dialog__head"><h2 id={id}>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Close /></button></div>
      {children}
      {actions && <div className="dialog__actions">{actions}</div>}
    </dialog>
  );
}
