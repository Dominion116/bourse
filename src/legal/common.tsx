import type { ReactNode } from 'react';

/** Change this whenever the meaning of either page changes. */
export const UPDATED = 'December 25, 2026';
/** Where people can write to us. An email address or a web address works, and both pages show it as soon as it is set. */
const CONTACT: string = '';

export const Out = ({ to, children }: { to: string; children: ReactNode }) => <a className="link docs__out" href={to} target="_blank" rel="noreferrer">{children}<span className="sr-only"> (opens in a new tab)</span></a>;
export const Contact = () => !CONTACT ? <p>We are setting up a contact address, and it will be published here.</p>
  : <p>You can reach us at {CONTACT.includes('@') ? <a className="link docs__out" href={`mailto:${CONTACT}`}>{CONTACT}</a> : <Out to={CONTACT}>{CONTACT.replace(/^https:\/\//, '')}</Out>}. Please never send us a password, a private key or a sign-in code, because we never need one.</p>;
