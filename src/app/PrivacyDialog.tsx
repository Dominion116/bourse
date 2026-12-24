import { Dialog } from '../components/Dialog';
import { PrivacyTable } from './PrivacyTable';

export function PrivacyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} wide title="This is who can read what." actions={<button type="button" className="btn btn--sm" onClick={onClose}>Close this table</button>}>
      <p>Bourse itself cannot read your balances or your orders.</p>
      <PrivacyTable />
    </Dialog>
  );
}
