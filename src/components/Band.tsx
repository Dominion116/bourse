import { useRef, useState } from 'react';
import { useInView } from '../lib/motion';
import { Pause, Play } from './icons';

/** A moving strip of full sentences. It rests when it is off screen or when the reader pauses it. */
export function Band({ lines }: { lines: string[] }) {
  const [paused, setPaused] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const inView = useInView(root);
  const repeated = Array.from({ length: Math.ceil(9 / lines.length) }, () => lines).flat();
  return (
    <div ref={root} role="region" aria-label={lines[0]} className="band" data-paused={paused || !inView}>
      <div className="band__track">
        {[0, 1].map((copy) => <ul key={copy} className="band__group" aria-hidden={copy === 1}>{repeated.map((line, i) => <li key={i} aria-hidden={i >= lines.length || undefined}>{line}</li>)}</ul>)}
      </div>
      <button type="button" className="band__toggle" aria-label={paused ? 'Play the moving text' : 'Pause the moving text'} onClick={() => setPaused(!paused)}>{paused ? <Play /> : <Pause />}</button>
    </div>
  );
}
