/**
 * A fade and an arrow on every edge of a scroller that has more beyond it.
 * iPad Safari hides its scrollbars, so this is how a child can tell.
 *
 * Any element under `root` whose style lets it scroll gets one, so a new menu
 * needs nothing. The hint is laid over the scroller as its sibling and takes
 * no taps. Work happens only on scrolls and changes, never every frame.
 */

const EDGES = ['up', 'down', 'left', 'right'];
/** Text boxes scroll on their own terms. */
const SKIP = new Set(['TEXTAREA', 'INPUT', 'SELECT', 'CANVAS']);
/** Pixels of rounding and padding that are not worth pointing at. */
const SLACK = 4;
const scrolls = (v) => v === 'auto' || v === 'scroll';

export function watchScrollHints(root) {
  const hints = new Map();   // scroller -> its hint
  const sized = new WeakSet();
  let queued = 0;

  const later = () => { queued ||= requestAnimationFrame(run); };
  const resize = new ResizeObserver(later);
  // observe() again would report again, for ever.
  const watch = (el) => { if (!sized.has(el)) { sized.add(el); resize.observe(el); } };
  const mine = (el) => el.classList.contains('scroll-hint') || !!el.parentElement?.classList.contains('scroll-hint');

  function make() {
    const hint = document.createElement('div');
    hint.className = 'scroll-hint hidden';
    hint.setAttribute('aria-hidden', 'true');
    for (const edge of EDGES) {
      const i = document.createElement('i');
      i.className = 'hidden';
      i.dataset.edge = edge;
      hint.append(i);
    }
    return hint;
  }

  // Written only when it differs, or the observer below would wake itself.
  const flag = (el, hidden) => { if (el.classList.contains('hidden') !== hidden) el.classList.toggle('hidden', hidden); };

  function update(el, hint) {
    const style = getComputedStyle(el);
    const across = scrolls(style.overflowX) ? el.scrollWidth - el.clientWidth : 0;
    const down = scrolls(style.overflowY) ? el.scrollHeight - el.clientHeight : 0;
    const more = el.clientHeight ? {
      up: down > SLACK && el.scrollTop > SLACK,
      down: down - el.scrollTop > SLACK,
      left: across > SLACK && el.scrollLeft > SLACK,
      right: across - el.scrollLeft > SLACK,
    } : {};
    flag(hint, !EDGES.some(e => more[e]));
    for (const i of hint.children) flag(i, !more[i.dataset.edge]);
    if (hint.classList.contains('hidden')) return;
    const box = el.parentElement;
    if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
    const at = `left:${el.offsetLeft}px;top:${el.offsetTop}px;width:${el.offsetWidth}px;height:${el.offsetHeight}px`;
    if (hint.dataset.at !== at) {
      hint.dataset.at = at;
      hint.style.cssText = at;
    }
  }

  function run() {
    queued = 0;
    for (const el of root.querySelectorAll('*')) {
      if (hints.has(el) || SKIP.has(el.tagName) || mine(el)) continue;
      const style = getComputedStyle(el);
      if (scrolls(style.overflowX) || scrolls(style.overflowY)) hints.set(el, make());
    }
    for (const [el, hint] of hints) {
      if (!el.isConnected) {
        hint.remove();
        hints.delete(el);
        continue;
      }
      if (hint.previousElementSibling !== el) el.after(hint);
      watch(el);
      for (const child of el.children) watch(child);
      update(el, hint);
    }
  }

  new MutationObserver((changes) => {
    if (changes.some(c => !(c.target.nodeType === 1 && mine(c.target))
      && ![...c.addedNodes].some(n => n.classList?.contains('scroll-hint')))) later();
  }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
  // Scrolling does not bubble, so catch it on the way down.
  root.addEventListener('scroll', (e) => {
    const hint = hints.get(e.target);
    if (hint) update(e.target, hint);
  }, { capture: true, passive: true });
  window.addEventListener('resize', later);
  later();
}
