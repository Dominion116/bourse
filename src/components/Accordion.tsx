import { useId, useState } from 'react';
import { ChevronDown } from './icons';

export type Question = { q: string; a: string };

export function Accordion({ items, initial = -1 }: { items: Question[]; initial?: number }) {
  const [open, setOpen] = useState(initial);
  const id = useId();
  return (
    <div>
      {items.map(({ q, a }, i) => (
        <div key={q} className="faq__item">
          <h3><button type="button" className="faq__q" id={`${id}q${i}`} aria-expanded={open === i} aria-controls={`${id}a${i}`} onClick={() => setOpen(open === i ? -1 : i)}>{q}<ChevronDown /></button></h3>
          <div className="faq__a" id={`${id}a${i}`} role="region" aria-labelledby={`${id}q${i}`} hidden={open !== i}><p>{a}</p></div>
        </div>
      ))}
    </div>
  );
}
