/**
 * Keep an element at the same place on screen while content above it re-renders (bet-type switch: the
 * coupon panel above grows/shrinks, results load a moment later). Browsers without scroll anchoring
 * (iOS Safari) would otherwise make the page jump. Corrects for `ms`, stops at once if the user scrolls.
 */
function scroller(el: Element): Element | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null; // the window
}
export function pinScroll(el: Element | null | undefined, ms = 1500) {
  if (!el || typeof window === 'undefined' || !(el as HTMLElement).getBoundingClientRect) return;
  const top0 = el.getBoundingClientRect().top; const sc = scroller(el); const end = Date.now() + ms;
  let stop = false; const off = () => { stop = true; };
  const evs = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
  evs.forEach((e) => window.addEventListener(e, off, { passive: true, once: true, capture: true }));
  const fix = () => {
    if (stop || !el.isConnected || Date.now() > end) { evs.forEach((e) => window.removeEventListener(e, off, true)); return; }
    const d = el.getBoundingClientRect().top - top0;
    if (Math.abs(d) > 1) { if (sc) sc.scrollTop += d; else window.scrollBy(0, d); }
    requestAnimationFrame(fix);
  };
  requestAnimationFrame(fix);
}
