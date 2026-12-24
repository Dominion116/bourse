import { useImperativeHandle, useRef, type Ref } from 'react';

const R = 44;
const DEPTH = 13;

/** Works out the outline of a thick disc turned by `angle` radians. */
function geometry(angle: number) {
  const c = Math.cos(angle);
  const minor = Math.max(R * Math.abs(c), 0.6);
  const front = (-DEPTH / 2) * Math.sin(angle) * (c < 0 ? -1 : 1);
  const back = -front;
  const sweep = back > front ? 0 : 1;
  const arc = (rx: number, ry: number) => `A${rx} ${ry} 0 0 `;
  return {
    body: `M${-R} ${front}L${-R} ${back}${arc(R, minor)}${sweep} ${R} ${back}L${R} ${front}${arc(R, minor)}${sweep ? 0 : 1} ${-R} ${front}Z`,
    front,
    minor,
  };
}

export type CoinHandle = { turn: (angle: number) => void };

/** A line-drawn coin with real thickness. Call `turn` to rotate it in space. */
export function Coin({ angle = 0.6, rotate = 0, size = 96, ref }: { angle?: number; rotate?: number; size?: number; ref?: Ref<CoinHandle> }) {
  const body = useRef<SVGPathElement>(null);
  const face = useRef<SVGEllipseElement>(null);
  const inner = useRef<SVGEllipseElement>(null);
  const g = geometry(angle);

  useImperativeHandle(ref, () => ({
    turn(a) {
      const n = geometry(a);
      body.current?.setAttribute('d', n.body);
      for (const [el, k] of [[face.current, 1], [inner.current, 0.76]] as const) {
        el?.setAttribute('cy', String(n.front));
        el?.setAttribute('ry', String(n.minor * k));
      }
    },
  }), []);

  return (
    <svg className="coin" width={size} height={size} viewBox="-50 -50 100 100" aria-hidden="true">
      <g transform={`rotate(${rotate})`} stroke="var(--illus-line)" strokeWidth="1.25" strokeLinejoin="round">
        <path ref={body} d={g.body} fill="var(--illus-paper)" />
        <ellipse ref={face} rx={R} ry={g.minor} cy={g.front} fill="var(--illus-paper)" />
        <ellipse ref={inner} rx={R * 0.76} ry={g.minor * 0.76} cy={g.front} fill="var(--illus-shade)" />
      </g>
    </svg>
  );
}
