import { useId, useRef, useState } from 'react';
import { useEased, usePointer } from '../lib/motion';
import { MarkShape } from './icons';
import './illustrations.css';

function Inks({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-ink`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style={{ stopColor: 'var(--illus-from)' }} />
        <stop offset="1" style={{ stopColor: 'var(--illus-to)' }} />
      </linearGradient>
      <pattern id={`${id}-dots`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
        <circle cx="3.5" cy="3.5" r="1.7" fill="var(--illus-to)" />
      </pattern>
    </defs>
  );
}

/* ---------- The order that goes round: a coin inside a turning ribbon ---------- */
const polar = (r: number, deg: number) => `${(r * Math.cos((deg * Math.PI) / 180)).toFixed(1)} ${(r * Math.sin((deg * Math.PI) / 180)).toFixed(1)}`;
const RIBBON = 106;
const arcPath = (from: number, to: number) => `M${polar(RIBBON, from)}A${RIBBON} ${RIBBON} 0 0 1 ${polar(RIBBON, to)}`;
const headPath = (at: number) => `M${polar(RIBBON - 36, at)}L${polar(RIBBON + 36, at)}L${polar(RIBBON + 4, at + 34)}Z`;

export function OrderCoin() {
  const id = useId();
  const root = useRef<HTMLButtonElement>(null);
  const spins = useRef(0);
  const pointer = useRef(0);
  const ring = useRef<SVGGElement>(null);
  const shadow = useRef<SVGGElement>(null);
  const face = useRef<SVGGElement>(null);
  const eased = useEased(2, ([turn, tilt]) => {
    for (const el of [ring.current, shadow.current]) el?.setAttribute('transform', `rotate(${turn.toFixed(2)})`);
    face.current?.setAttribute('transform', `translate(${(tilt * 5).toFixed(2)} 0)`);
  }, 0.07);
  const aim = () => { eased.target[0] = pointer.current * 38 + spins.current * 180; eased.target[1] = pointer.current; eased.kick(); };
  usePointer(root, (x) => { pointer.current = x; aim(); });

  const arrows = (kind: 'shadow' | 'ink') => [[188, 322], [8, 142]].map(([from, to], i) => (
    kind === 'shadow'
      ? <g key={from} className="solid"><path d={arcPath(from, to)} className="none line" style={{ strokeWidth: 42, strokeLinecap: 'butt' }} /><path d={headPath(to)} className="line" /></g>
      : (
        <g key={from}>
          <path d={arcPath(from, to)} className="none line" style={{ strokeWidth: 42, strokeLinecap: 'butt' }} />
          <path d={headPath(to)} fill={i ? 'var(--illus-paper)' : 'var(--illus-to)'} className="line" />
          <path d={arcPath(from, to + 1)} className="none" stroke={i ? 'var(--illus-paper)' : `url(#${id}-ink)`} strokeWidth="38" />
          {i === 1 && <path d={arcPath(from, to + 1)} className="none" stroke={`url(#${id}-dots)`} strokeWidth="38" />}
        </g>
      )
  ));

  return (
    <button ref={root} type="button" className="illus__stage" aria-label="Turn the coin." onClick={() => { spins.current += 1; aim(); }}>
      <svg className="illus" viewBox="0 0 320 400" aria-hidden="true">
        <Inks id={id} />
        <g transform="translate(160 200) rotate(-16) scale(.8 1)">
          <g transform="translate(-13 7)"><g ref={shadow}>{arrows('shadow')}</g></g>
          <g ref={ring}>{arrows('ink')}</g>
          <ellipse cx="-18" cy="4" rx="68" ry="68" className="solid line" />
          <ellipse rx="68" ry="68" className="paper line" />
          <g ref={face}>
            <ellipse rx="55" ry="55" className="paper line" />
            <g transform="translate(-30 -31) scale(2.6)" className="solid"><MarkShape /></g>
          </g>
        </g>
      </svg>
    </button>
  );
}

/* ---------- The batch: a balance that tips towards the pointer ---------- */
const ARM = 96;
const PIVOT = { x: 160, y: 122 };

function Pan({ id }: { id: string }) {
  return (
    <>
      <path d="M0 0-40 66M0 0 40 66M0 0V60" className="none line" style={{ strokeWidth: 1.5 }} />
      <path d="M-42 66v10a42 15 0 0 0 84 0V66" className="paper line" />
      <ellipse cy="66" rx="42" ry="15" className="solid line" />
      <path d="M-40 69a42 13 0 0 1 80 0a42 13 0 0 1-80 0" fill={`url(#${id}-ink)`} />
    </>
  );
}

export function BatchScale() {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const beam = useRef<SVGGElement>(null);
  const left = useRef<SVGGElement>(null);
  const right = useRef<SVGGElement>(null);
  const eased = useEased(1, ([tilt]) => {
    const deg = -13 + tilt * 26;
    const rad = (deg * Math.PI) / 180;
    const dx = Math.cos(rad) * ARM, dy = Math.sin(rad) * ARM;
    beam.current?.setAttribute('transform', `translate(${PIVOT.x} ${PIVOT.y}) rotate(${deg.toFixed(2)})`);
    left.current?.setAttribute('transform', `translate(${PIVOT.x - dx} ${PIVOT.y - dy})`);
    right.current?.setAttribute('transform', `translate(${PIVOT.x + dx} ${PIVOT.y + dy})`);
  }, 0.06);
  usePointer(root, (x) => { eased.target[0] = x === 0 ? 0 : (x + 1) / 2; eased.kick(); });

  return (
    <div ref={root} className="illus__stage" role="img" aria-label="A balance scale weighs two orders against each other.">
      <svg className="illus" viewBox="0 0 320 400" aria-hidden="true">
        <Inks id={id} />
        <ellipse cx="136" cy="340" rx="56" ry="24" fill={`url(#${id}-dots)`} />
        <path d="M112 330v10a48 18 0 0 0 96 0v-10" className="paper line" />
        <ellipse cx="160" cy="330" rx="48" ry="18" className="paper line" />
        <path d="M146 300c0 16-14 20-18 28a32 11 0 0 0 64 0c-4-8-18-12-18-28z" className="paper line" />
        <path d="M149 136v166a11 4 0 0 0 22 0V136z" className="paper line" />
        <g ref={beam}><rect x={-ARM - 6} y="-5" width={ARM * 2 + 12} height="10" rx="3" className="paper line" /></g>
        <path d="M136 108l24-12 24 12v28l-24 12-24-12z" className="paper line" />
        <path d="M136 108l24 12v28l-24-12z" className="solid line" />
        <path d="M136 108l24 12 24-12M160 120v28" className="none line" />
        <path d="M154 104V88h12v16a6 3 0 0 1-12 0z" className="paper line" />
        <circle cx="160" cy="76" r="14" className="paper line" />
        <g ref={left}><Pan id={id} /></g>
        <g ref={right}><Pan id={id} /></g>
      </svg>
    </div>
  );
}

/* ---------- The vault: two bundles of notes behind a shield ---------- */
const iso = (x: number, y: number, z = 0) => `${((x - y) * 0.866).toFixed(1)} ${((x + y) * 0.5 - z).toFixed(1)}`;
const poly = (pts: number[][]) => `M${pts.map(([x, y, z]) => iso(x, y, z)).join('L')}Z`;
const W = 128, D = 84, H = 26, B1 = 50, B2 = 78;

function Bundle({ id }: { id: string }) {
  const disc = Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return [W / 2 + Math.cos(a) * 24, D / 2 + Math.sin(a) * 24, H]; });
  return (
    <g transform={`translate(${-((W - D) * 0.866) / 2} ${-(W + D) / 4})`}>
      <path d={poly([[0, D, 0], [W, D, 0], [W, D, H], [0, D, H]])} className="paper line" />
      <path d={poly([[W, 0, 0], [W, D, 0], [W, D, H], [W, 0, H]])} className="paper line" />
      <path d={poly([[0, 0, H], [W, 0, H], [W, D, H], [0, D, H]])} fill={`url(#${id}-ink)`} className="line" />
      <path d={poly([[24, 10, H], [W - 24, 10, H], [W - 10, 24, H], [W - 10, D - 24, H], [W - 24, D - 10, H], [24, D - 10, H], [10, D - 24, H], [10, 24, H]])} className="none line" style={{ strokeWidth: 1.5 }} />
      <path d={poly(disc)} className="paper line" style={{ strokeWidth: 1.5 }} />
      <path d={poly([[B1, 0, H], [B2, 0, H], [B2, D, H], [B1, D, H]])} className="paper line" />
      <path d={poly([[B1, D, 0], [B2, D, 0], [B2, D, H], [B1, D, H]])} className="paper line" />
    </g>
  );
}

const SHIELD = 'M0-92C24-74 54-66 80-66C84-6 60 58 0 94C-60 58-84-6-80-66C-54-66-24-74 0-92Z';

export function Vault({ active = true }: { active?: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLButtonElement>(null);
  const top = useRef<SVGGElement>(null);
  const shield = useRef<SVGGElement>(null);
  const eased = useEased(2, ([x, y]) => {
    top.current?.setAttribute('transform', `translate(0 ${(-y * 8).toFixed(2)})`);
    shield.current?.setAttribute('transform', `translate(${(x * 9).toFixed(2)} ${(y * 6).toFixed(2)})`);
  });
  usePointer(root, (x, y) => { eased.target[0] = x; eased.target[1] = y; eased.kick(); });

  return (
    <button ref={root} type="button" className="illus__stage vault" data-locked={active && !open} aria-pressed={!open} aria-label="Lock the notes behind the shield." onClick={() => setOpen(!open)}>
      <svg className="illus" viewBox="0 0 320 400" aria-hidden="true">
        <Inks id={id} />
        <path d={poly([[0, 0, 0], [118, 0, 0], [118, 78, 0], [0, 78, 0]])} transform="translate(134 246)" fill={`url(#${id}-dots)`} />
        <g transform="translate(142 246)"><Bundle id={id} /></g>
        <g transform="translate(142 212)"><g className="vault__top"><g ref={top}><Bundle id={id} /></g></g></g>
        <g transform="translate(188 214)">
          <g className="vault__shield">
            <g ref={shield}>
              <g transform="rotate(-14)">
                <path d={SHIELD} transform="translate(-13 9)" className="solid line" />
                <path d={SHIELD} className="paper line" />
                <path d={SHIELD} transform="scale(.84)" fill={`url(#${id}-ink)`} />
                <g className="vault__key"><path d="M0-22a14 14 0 0 1 7 26l5 28h-24l5-28a14 14 0 0 1 7-26z" className="solid" /></g>
              </g>
            </g>
          </g>
        </g>
      </svg>
    </button>
  );
}
