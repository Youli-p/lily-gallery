// Contact: the "Say hello" button opens an email and leans toward the cursor as it comes near (a magnetic
// button); "Copy email" copies the address for people who don't use a mail app. The address lives in one place:
// data-email on the button in index.html. Until it is filled in, the button just stays on the page.
import gsap from 'gsap';

const MAGNET = { reach: 110, pull: 0.32, inner: 0.16 }; // px around the button; how far the button and its label follow

export function startContact({ reduce }) {
  const btn = document.querySelector('.contact .hello'), copy = document.querySelector('.contact .copy');
  if (!btn) return;
  const email = (btn.dataset.email || '').trim();
  if (email) {
    btn.href = `mailto:${email}`;
    if (copy) {
      copy.hidden = false;
      copy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(email); copy.textContent = 'Copied: talk soon'; }
        catch { copy.textContent = email; }                  // no clipboard: show the address to copy by hand
        clearTimeout(copy._t); copy._t = setTimeout(() => (copy.textContent = 'Copy email'), 2400);
      });
    }
  }

  if (reduce || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const inner = btn.querySelector('.hello-in');
  const bx = gsap.quickTo(btn, 'x', { duration: 0.6, ease: 'power3.out' }), by = gsap.quickTo(btn, 'y', { duration: 0.6, ease: 'power3.out' });
  const ix = gsap.quickTo(inner, 'x', { duration: 0.6, ease: 'power3.out' }), iy = gsap.quickTo(inner, 'y', { duration: 0.6, ease: 'power3.out' });
  let near = false;
  addEventListener('pointermove', (e) => {
    const r = btn.getBoundingClientRect();
    const cx = r.left + r.width / 2 - gsap.getProperty(btn, 'x'), cy = r.top + r.height / 2 - gsap.getProperty(btn, 'y');
    const dx = e.clientX - cx, dy = e.clientY - cy;
    // distance from the button's edge, not its centre
    const ex = Math.max(0, Math.abs(dx) - r.width / 2), ey = Math.max(0, Math.abs(dy) - r.height / 2);
    if (Math.hypot(ex, ey) < MAGNET.reach) {
      near = true;
      bx(dx * MAGNET.pull); by(dy * MAGNET.pull); ix(dx * MAGNET.inner); iy(dy * MAGNET.inner);
    } else if (near) {
      near = false; bx(0); by(0); ix(0); iy(0);
    }
  }, { passive: true });
}
