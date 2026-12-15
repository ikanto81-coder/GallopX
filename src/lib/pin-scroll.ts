/**
 * Keep an element at the same place on screen while content above it re-renders (bet-type switch: the
 * coupon panel above grows/shrinks, results load a moment later). Browsers without scroll anchoring
 * (iOS Safari) would otherwise make the page jump. Corrects for `ms`, stops at once if the user scrolls.
 */
function scroller(el: Element): Element | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    // Count overflow:auto even before it overflows: a result block can turn it into the
    // real scroller mid-pin, and window.scrollBy would then miss the jump.
    if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') return p;
  }
  return null; // the window
}
/** Active "keep the viewport's bottom reachable" holds, one per scroll container. */
const holds = new Map<HTMLElement, () => void>();
/** Drop every reserved space (e.g. when another tab opens). */
let cancelActivePin: (() => void) | null = null;
export function clearScrollHolds() {
  cancelActivePin?.();
  cancelActivePin = null;
  [...holds.values()].forEach((done) => done());
}

/**
 * Reserve space under the viewport: if the content under it got shorter (e.g. old results removed), the browser
 * would clamp the scroll position and throw the page up. Keep a min-height that only reaches the bottom of what is
 * on screen and shrinks (never grows) as the user scrolls up, so it never adds scrollable blank space.
 */
function holdViewportBottom(holder: HTMLElement, sc: Element | null, prevMin: string) {
  const need = () => {
    if (sc) {
      const top = holder.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
      return sc.scrollTop + sc.clientHeight - top - (parseFloat(getComputedStyle(sc).paddingBottom) || 0);
    }
    const top = holder.getBoundingClientRect().top + window.scrollY;
    return window.scrollY + window.innerHeight - top - (parseFloat(getComputedStyle(holder).marginBottom) || 0);
  };
  let cur = Math.ceil(need());
  const target: EventTarget = sc || window;
  const done = () => { target.removeEventListener('scroll', onScroll); holder.style.minHeight = prevMin; holds.delete(holder); };
  const onScroll = () => {
    if (!holder.isConnected) { done(); return; }
    const n = Math.ceil(need());
    if (n < cur) { cur = n; if (cur <= 0) { done(); return; } holder.style.minHeight = `${cur}px`; }
  };
  if (cur <= 0) { holder.style.minHeight = prevMin; return; }
  holder.style.minHeight = `${cur}px`;
  target.addEventListener('scroll', onScroll, { passive: true });
  holds.set(holder, done);
}

export function pinScroll(el: Element | null | undefined, ms = 1500) {
  if (!el || typeof window === 'undefined' || !(el as HTMLElement).getBoundingClientRect) return;
  // Only one pin at a time: an earlier pin (bet-type button, AI pick) would fight this one
  // and scroll the heading off a short viewport.
  if (cancelActivePin) { const c = cancelActivePin; cancelActivePin = null; c(); }
  const top0 = el.getBoundingClientRect().top; const sc = scroller(el); const end = Date.now() + ms;
  // Hold the scrollable content's height while it re-renders: if a long block (e.g. old results) disappears, the
  // browser would otherwise clamp the scroll position and throw the page up towards the top card.
  const holder = (sc ? sc.firstElementChild : document.body) as HTMLElement | null;
  if (holder) holds.get(holder)?.();
  const prevMin = holder ? holder.style.minHeight : '';
  const scEl = sc as HTMLElement | null;
  const prevAnchor = scEl ? scEl.style.overflowAnchor : '';
  if (scEl) scEl.style.overflowAnchor = 'none';
  // + one viewport of slack below, so content growing above the element can still be compensated by scrolling.
  if (holder) holder.style.minHeight = `${holder.offsetHeight + (sc ? sc.clientHeight : window.innerHeight)}px`;
  const release = () => {
    if (scEl) scEl.style.overflowAnchor = prevAnchor;
    if (holder) holdViewportBottom(holder, sc, prevMin);
  };
  let stop = false; const ignoreUntil = Date.now() + 200;
  const off = () => { if (Date.now() < ignoreUntil) return; stop = true; };
  const evs = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
  evs.forEach((e) => window.addEventListener(e, off, { passive: true, capture: true }));
  const apply = () => {
    if (!el.isConnected) return;
    const d = el.getBoundingClientRect().top - top0;
    if (Math.abs(d) > 1) { if (sc) sc.scrollTop += d; else window.scrollBy(0, d); }
  };
  const finish = (releaseHold = true) => {
    evs.forEach((e) => window.removeEventListener(e, off, true));
    ro?.disconnect();
    if (cancelActivePin === abort) cancelActivePin = null;
    if (releaseHold) release();
    else if (scEl) scEl.style.overflowAnchor = prevAnchor;
  };
  const abort = () => { stop = true; finish(false); };
  cancelActivePin = abort;
  const fix = () => {
    if (stop || !el.isConnected || Date.now() > end) { if (!stop) finish(true); return; }
    apply();
    requestAnimationFrame(fix);
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => apply()) : null;
  if (ro && holder) ro.observe(holder);
  if (ro && sc) ro.observe(sc);
  apply();
  requestAnimationFrame(fix);
}
