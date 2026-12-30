// Jumping to a section. The story in between is some twenty-five screens long, so gliding through it (or landing at once
// while it all races past behind) is a mess. A long jump dips through the story's own dark light instead: it closes over
// the page, the page moves and settles behind it, and it opens on the section. Short distances simply glide.
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const NEAR = 1.6;                    // up to this many screens away: glide
const CLOSE = 520, HOLD = 140, OPEN = 900; // ms (opening matches .jump in style.css)
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(r));

const placeOf = (el) => (el ? el.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0) : 0);

// go straight to a place, with everything that follows the scroll already caught up
async function land(el, lenis) {
  for (let i = 0; i < 6; i++) { // a few frames: sections can shift a little as things pin and unpin
    const y = Math.max(0, Math.min(placeOf(el), document.documentElement.scrollHeight - innerHeight));
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo({ top: y, behavior: 'instant' });
    ScrollTrigger.update();
    for (const t of ScrollTrigger.getAll()) { const w = t.getTween?.(); if (typeof w?.progress === 'function') w.progress(1); }
    await frame();
  }
}

export function createJump({ lenis }) {
  let busy = false;
  // el: the section, or null for the top
  async function jump(el) {
    if (busy) return;
    const far = Math.abs(placeOf(el) - scrollY) / innerHeight;
    if (far < NEAR) { lenis.scrollTo(placeOf(el), { duration: 0.9 + far * 0.4, easing: (t) => 1 - (1 - t) ** 4 }); return; }
    busy = true;
    const veil = document.createElement('div');
    veil.className = 'jump';
    veil.setAttribute('aria-hidden', 'true');
    document.body.append(veil);
    lenis.stop();
    try {
      veil.offsetWidth; veil.classList.add('on');
      await wait(CLOSE);
      await land(el, lenis);
      await wait(HOLD);
    } finally {
      lenis.start();
      veil.classList.add('off'); veil.classList.remove('on');
      busy = false;
      setTimeout(() => veil.remove(), OPEN + 100);
    }
  }
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest?.('a[href^="#"]'), id = a?.getAttribute('href').slice(1);
    const el = id && id !== 'top' ? document.getElementById(id) : null;
    if (!el) return;
    e.preventDefault();
    if (location.hash !== `#${id}`) history.pushState(null, '', `#${id}`);
    jump(el).then(() => { el.tabIndex = -1; el.focus({ preventScroll: true }); }); // so the keyboard carries on from there
  });
  return jump;
}
export { land };
