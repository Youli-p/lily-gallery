// Custom cursor: a small dot that follows the mouse exactly and a ring that trails behind it.
// Over links and buttons the ring grows; over gallery cards it grows further and says "View".
// Only on devices with a real mouse; touch screens keep their normal behaviour.
export function startCursor({ reduce }) {
  if (!matchMedia('(pointer: fine)').matches) return;

  const ring = document.createElement('div');
  ring.className = 'cur-ring';
  ring.innerHTML = '<span>View</span>';
  const dot = document.createElement('div');
  dot.className = 'cur-dot';
  ring.setAttribute('aria-hidden', 'true');
  dot.setAttribute('aria-hidden', 'true');
  document.body.append(ring, dot);
  document.documentElement.classList.add('has-cursor');

  let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y, seen = false;
  addEventListener('pointermove', (e) => {
    x = e.clientX; y = e.clientY;
    if (!seen) { seen = true; rx = x; ry = y; document.documentElement.classList.add('cur-on'); }
  });
  document.addEventListener('pointerleave', () => document.documentElement.classList.remove('cur-on'));
  document.addEventListener('pointerenter', () => { if (seen) document.documentElement.classList.add('cur-on'); });
  addEventListener('pointerdown', () => ring.classList.add('press'));
  addEventListener('pointerup', () => ring.classList.remove('press'));

  // what's under the pointer decides the ring's state
  addEventListener('pointerover', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    const card = t?.closest('.card');
    const link = t?.closest('a, button, [role="button"], input, label');
    ring.classList.toggle('is-card', !!card);
    ring.classList.toggle('is-link', !card && !!link);
  });

  const follow = reduce ? 1 : 0.18;
  (function tick() {
    rx += (x - rx) * follow;
    ry += (y - ry) * follow;
    dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    requestAnimationFrame(tick);
  })();
}
