import { useEffect, useRef, useState, type RefObject } from 'react';

export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs `onFrame` with scroll changes, at most once per frame. */
export function useScrollFrame(onFrame: () => void) {
  const cb = useRef(onFrame);
  useEffect(() => { cb.current = onFrame; });
  useEffect(() => {
    let id = 0;
    const queue = () => { id ||= requestAnimationFrame(() => { id = 0; cb.current(); }); };
    queue();
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    return () => { cancelAnimationFrame(id); removeEventListener('scroll', queue); removeEventListener('resize', queue); };
  }, []);
}

/**
 * Eases a value set towards its target and stops the loop once it settles,
 * so nothing runs while the page is still.
 */
export function useEased(count: number, onFrame: (values: number[]) => void, ease = 0.09) {
  const cb = useRef(onFrame);
  useEffect(() => { cb.current = onFrame; });
  const api = useRef<{ target: number[]; kick: () => void }>({ target: Array(count).fill(0), kick: () => {} });
  useEffect(() => {
    const now = [...api.current.target];
    let id = 0;
    const tick = () => {
      let moving = false;
      api.current.target.forEach((t, i) => {
        const d = t - now[i];
        if (Math.abs(d) > 0.0008) { now[i] += d * (prefersReducedMotion() ? 1 : ease); moving = true; } else now[i] = t;
      });
      cb.current(now);
      id = moving ? requestAnimationFrame(tick) : 0;
    };
    api.current.kick = () => { id ||= requestAnimationFrame(tick); };
    cb.current(now);
    return () => cancelAnimationFrame(id);
  }, [ease]);
  return api.current;
}

/** Reports the pointer inside an element from -1 to 1 on both axes, and 0, 0 when it leaves. */
export function usePointer(ref: RefObject<Element | null>, onMove: (x: number, y: number) => void) {
  const cb = useRef(onMove);
  useEffect(() => { cb.current = onMove; });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const move = (e: Event) => {
      if (prefersReducedMotion()) return;
      const { clientX, clientY } = e as PointerEvent;
      const r = el.getBoundingClientRect();
      cb.current(((clientX - r.left) / r.width) * 2 - 1, ((clientY - r.top) / r.height) * 2 - 1);
    };
    const leave = () => cb.current(0, 0);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', move);
    el.addEventListener('pointerleave', leave);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerdown', move); el.removeEventListener('pointerleave', leave); };
  }, [ref]);
}

export function useInView(ref: RefObject<Element | null>, options?: IntersectionObserverInit) {
  const [inView, setInView] = useState(false);
  const { threshold, rootMargin } = options ?? {};
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold, rootMargin });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, threshold, rootMargin]);
  return inView;
}
