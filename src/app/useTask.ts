import { useState } from 'react';
import { DataError } from '../data/types';

/** Runs one request at a time and keeps the message to show if it fails. */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await work(); } catch (e) { setError(e instanceof DataError ? e.message : 'Something stopped this from finishing. You can try again now.'); } finally { setBusy(false); }
  };
  return { busy, error, setError, run };
}
