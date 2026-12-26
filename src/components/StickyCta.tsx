import { useEffect, useState } from 'react';

/**
 * On phones, keeps the main action in reach once the page's own button has scrolled away. It steps aside wherever an
 * element marked `data-cta` is on screen, which is each page's own button and its footer.
 */
export function StickyCta({ href, children }: { href: string; children: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const seen = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target);
      setShown(!seen.size);
    });
    document.querySelectorAll('[data-cta]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return <div className="sticky-cta" data-shown={shown}><a className="btn" href={href}>{children}</a></div>;
}
