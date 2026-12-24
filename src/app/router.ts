import { useSyncExternalStore } from 'react';

/** Screens live after the # so the site stays a set of plain files. Other hashes, such as #main, leave the screen alone. */
let last = '';
const read = () => { if (!location.hash || location.hash.startsWith('#/')) last = location.hash.slice(2); return last; };
const listen = (l: () => void) => { addEventListener('hashchange', l); return () => removeEventListener('hashchange', l); };

export const useRoute = () => useSyncExternalStore(listen, read);
export const parts = (route: string) => route.split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
export const href = (...path: string[]) => `#/${path.map(encodeURIComponent).join('/')}`;
export const go = (...path: string[]) => { location.hash = href(...path); };
