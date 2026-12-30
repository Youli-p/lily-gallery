// The hint to scroll: a thin line at the foot of the hero with a small petal drifting down it. It comes only if you
// have been on the hero for a few seconds without scrolling, and the first scroll puts it away for good.
const WAIT = 3000;

export function startCue() {
  let timer = 0, cue = null;
  const wait = () => { timer = setTimeout(show, WAIT); };
  const moved = () => {
    if (scrollY < 8) return;
    clearTimeout(timer);
    removeEventListener('scroll', moved);
    removeEventListener('intro:done', wait);
    if (cue) { cue.classList.remove('on'); setTimeout(() => cue.remove(), 900); }
  };
  function show() {
    cue = document.createElement('div');
    cue.className = 'cue';
    cue.setAttribute('aria-hidden', 'true');
    cue.innerHTML = '<svg viewBox="0 0 12 18"><path d="M6 17.5C1.6 13.4 0.8 6.4 6.6 0.5C11.4 6 11 13 6 17.5Z"/></svg>';
    document.body.append(cue);
    cue.offsetWidth; // so it fades in
    cue.classList.add('on');
  }
  addEventListener('scroll', moved, { passive: true });
  if (scrollY >= 8) moved();
  else if (document.documentElement.classList.contains('intro-on')) addEventListener('intro:done', wait, { once: true });
  else wait();
}
