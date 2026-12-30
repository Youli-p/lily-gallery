// Custom cursor: a small liquid-glass bubble that bends whatever is behind it, with a tiny dot marking the
// exact point. It trails the mouse slightly.
//   over a link          the bubble grows a little
//   over an outside link the dot becomes a small arrow ↗
//   over a gallery card  the bubble grows into a bigger lens over the artwork
//   while pressing       it squeezes
// Only on devices with a real mouse; touch screens keep their normal behaviour.

const SIZE = 40;  // bubble diameter (px)
const LENS = 10;  // how far in from the rim the glass bends the background (the middle stays clear)
const BEND = 20;  // how strongly it bends

const ARROW = '<svg class="c-arrow" viewBox="0 0 12 12" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"><path d="M2.5 9.5 L9.5 2.5 M4.5 2.5 H9.5 V7.5"/></svg>';

// Displacement map for the glass: near the rim, each pixel samples from further in, like a thick lens.
// Encoded for feDisplacementMap: red = x offset, green = y offset (128 = none).
function lensMap(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const r = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let dx = x + 0.5 - r, dy = y + 0.5 - r;
      const dist = Math.hypot(dx, dy) || 1;
      const edge = r - dist; // distance in from the rim
      const k = edge < 0 ? 0 : edge < LENS ? (1 - edge / LENS) ** 2 : 0;
      dx /= dist; dy /= dist;
      const i = (y * size + x) * 4;
      img.data[i] = 128 - dx * 127 * k;
      img.data[i + 1] = 128 - dy * 127 * k;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

export function startCursor({ reduce }) {
  if (!matchMedia('(pointer: fine)').matches) return;

  const root = document.createElement('div');
  root.className = 'c';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `
    <div class="c-body"><div class="c-glass"></div><span class="c-dot"></span>${ARROW}</div>
    <svg width="0" height="0" style="position:absolute">
      <filter id="c-lens" filterUnits="userSpaceOnUse" x="0" y="0" width="${SIZE}" height="${SIZE}" color-interpolation-filters="sRGB">
        <feImage x="0" y="0" width="${SIZE}" height="${SIZE}" preserveAspectRatio="none" href="${lensMap(SIZE)}"/>
        <feDisplacementMap in="SourceGraphic" scale="${BEND}" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </svg>`;
  // feDisplacementMap's second input is the feImage above
  root.querySelector('feImage').setAttribute('result', 'map');
  root.querySelector('feDisplacementMap').setAttribute('in2', 'map');
  document.body.append(root);
  document.documentElement.classList.add('has-cursor');

  // The bending glass works in Chromium browsers; elsewhere the bubble is lightly frosted glass instead.
  const chromium = !!navigator.userAgentData?.brands?.some((b) => /Chromium/.test(b.brand));
  root.classList.add(chromium ? 'c-lens' : 'c-frost');

  let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y, seen = false;
  addEventListener('pointermove', (e) => {
    x = e.clientX; y = e.clientY;
    if (!seen) { seen = true; rx = x; ry = y; root.classList.add('on'); }
  });
  document.addEventListener('pointerleave', () => root.classList.remove('on'));
  document.addEventListener('pointerenter', () => { if (seen) root.classList.add('on'); });
  addEventListener('pointerdown', () => root.classList.add('press'));
  addEventListener('pointerup', () => root.classList.remove('press'));

  addEventListener('pointerover', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    const card = !!t?.closest('.card, button.mw-tile');
    const link = t?.closest('a, button, [role="button"], input, label, select, textarea');
    root.classList.toggle('is-card', card);
    root.classList.toggle('is-link', !card && !!link);
    root.classList.toggle('is-out', !card && !!link?.matches('a[target="_blank"], a[href^="http"]'));
  });

  const follow = reduce ? 1 : 0.22;
  (function tick() {
    rx += (x - rx) * follow;
    ry += (y - ry) * follow;
    root.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    requestAnimationFrame(tick);
  })();
}
