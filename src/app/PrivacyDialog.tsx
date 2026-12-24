import { Dialog } from '../components/Dialog';

/* This is the table from section 3 of the PRD, in the reader's words. */
const ROWS = [
  ['Your balances', 'You can, and so can your accountant if you share.', 'Nobody else sees anything.'],
  ['The size of each order', 'Only you can.', 'People can see that your address joined a batch for that asset.'],
  ['Your dividends', 'You can, and so can your accountant if you share.', 'The dividend for each share is public.'],
  ['Your plans', 'Only you can read the amounts.', 'People can see that a plan exists and when it runs.'],
  ['The total of a batch', 'Everyone can, once it settles.', 'A batch of one would show your order, so Bourse warns you first.'],
  ['Prices, rules and fees', 'Everyone can.', 'These are always public.'],
];

export function PrivacyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} wide title="This is who can read what." actions={<button type="button" className="btn btn--sm" onClick={onClose}>Close this table</button>}>
      <p>Bourse itself cannot read your balances or your orders.</p>
      <table className="who">
        <thead><tr><th scope="col">Information</th><th scope="col">Who can read it</th><th scope="col">What is public</th></tr></thead>
        <tbody>{ROWS.map(([what, who, open]) => <tr key={what}><th scope="row">{what}</th><td>{who}</td><td>{open}</td></tr>)}</tbody>
      </table>
    </Dialog>
  );
}
