// Contact: "Say hello" opens a small card (the <dialog> #hello-card in index.html), in the site's own glass and
// light. Its one action is Copy email: the address goes to the clipboard and is never written on the page. It is
// kept in two halves on the card (data-user, data-domain) and only joined here, on click. Or find me elsewhere.
// Esc, the × and a click outside close it; focus returns to the button.
import gsap from 'gsap';

// the clipboard API, or the older copy command where that is blocked (some in-app and older browsers)
async function writeClip(text) {
  try { await navigator.clipboard.writeText(text); return; } catch {}
  const t = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
  t.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
  document.getElementById('hello-card').append(t);               // inside the open card, which holds focus
  t.select();
  const ok = document.execCommand('copy');
  t.remove();
  if (!ok) throw new Error('copy failed');
}

export function startContact({ reduce }) {
  const btn = document.querySelector('.contact .hello'), card = document.getElementById('hello-card');
  if (!btn || !card) return;
  const copy = card.querySelector('.hc-copy'), label = card.querySelector('.hc-copy-t'), note = card.querySelector('.hc-note');
  const email = () => `${card.dataset.user}@${card.dataset.domain}`;

  copy.addEventListener('click', async () => {
    clearTimeout(copy._t);
    try {
      await writeClip(email());
      label.textContent = 'Copied ✓'; note.textContent = 'Talk soon.';
      copy.classList.add('is-done');
    } catch {
      // no clipboard (an old browser, or blocked): say so, and point to LinkedIn rather than print the address
      note.textContent = "Couldn't copy here. LinkedIn works too.";
    }
    copy._t = setTimeout(() => { label.textContent = 'Copy email'; note.textContent = ''; copy.classList.remove('is-done'); }, 2600);
  });

  // open and close: the page stays put underneath (the same signal the artwork viewer uses)
  const hold = (open) => dispatchEvent(new CustomEvent('viewer', { detail: { open } }));
  // the custom cursor (cursor.js) would sit under the card's top layer: carry it into the card while it's open
  const cur = () => document.querySelector('body > .c, .hello-card > .c');
  const inner = card.querySelector('.hc-in');
  const open = () => {
    if (card.open) return;
    card.showModal();
    const c = cur(); if (c) card.append(c);
    hold(true);
    if (!reduce) gsap.fromTo(inner, { opacity: 0, y: 24, scale: 0.97, filter: 'blur(8px)' },
      { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', duration: 0.6, ease: 'power3.out', clearProps: 'filter,transform' });
    copy.focus();
  };
  const close = () => {
    if (!card.open || card._closing) return;
    const done = () => {
      card._closing = false; card.close(); hold(false);
      const c = cur(); if (c) document.body.append(c);
      btn.focus({ preventScroll: true });
    };
    if (reduce) return done();
    card._closing = true;
    gsap.to(inner, { opacity: 0, y: 14, scale: 0.98, duration: 0.3, ease: 'power2.in', onComplete: () => { gsap.set(inner, { clearProps: 'all' }); done(); } });
  };
  btn.addEventListener('click', open);
  card.querySelector('.hc-close').addEventListener('click', close);
  card.addEventListener('cancel', (e) => { e.preventDefault(); close(); });             // Esc
  card.addEventListener('click', (e) => { if (e.target === card) close(); });           // a click on the backdrop
}
