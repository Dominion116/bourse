import type { SVGProps } from 'react';

const icon = (d: string) => (props: SVGProps<SVGSVGElement>) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d={d} /></svg>
);
export const ChevronDown = icon('m6 9 6 6 6-6');
export const Home = icon('M4 11l8-7 8 7v9h-5v-6H9v6H4z');
export const Search = icon('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4');
export const Person = icon('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.500-6 8-6s8 2 8 6');
export const ArrowUpRight = icon('M7 17 17 7M8 7h9v9');
export const Backspace = icon('M9 5h11v14H9l-6-7zM12 9.500l5 5M17 9.500l-5 5');
export const Handles = icon('m9 7-5 5 5 5M15 7l5 5-5 5');
export const Lock = icon('M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3');
export const Check = icon('m5 12.500 4.500 4.500L19 7.500');
export const Alert = icon('M12 4 2.500 20h19zM12 10v4M12 17v.01');

export const Close = icon('M6 6l12 12M18 6 6 18');

export const MenuIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 8h16" /><path d="M4 16h16" /></svg>
);
export const Pause = () => <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="2.5" width="3.500" height="11" rx="1" /><rect x="9.500" y="2.500" width="3.500" height="11" rx="1" /></svg>;
export const Play = () => <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 2.500v11l9-5.500z" /></svg>;

export const MarkShape = () => (<><rect x="2" y="1.500" width="8" height="21" rx="1.500" /><path d="M11.500 1.500h5.250a4.750 4.750 0 0 1 0 9.500H11.500z" /><circle cx="17" cy="17.500" r="5" /></>);
export const Mark = ({ size = 28 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><MarkShape /></svg>;
