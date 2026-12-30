// Pop-up viewer for the Digital Art wall. Click a piece and it grows out of its tile into a full-screen view:
// images show large, videos play with controls. Arrows (or ← →) step through the pieces; Esc, the close button
// or a click on the dark backdrop closes it and the piece shrinks back into its tile.
import gsap from 'gsap';
import { isVideo, artBackground } from './tiles.js';

export function startViewer(items, { reduce }) {
  const root = document.createElement('div');
  root.className = 'vw';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Artwork viewer');
  root.innerHTML = `
    <div class="vw-bg"></div>
    <figure class="vw-fig">
      <div class="vw-box"></div>
      <figcaption><span class="vw-count"></span><b class="vw-title"></b><span class="vw-kind"></span></figcaption>
    </figure>
    <button type="button" class="vw-close">Close <span aria-hidden="true">✕</span></button>
    <button type="button" class="vw-nav vw-prev" aria-label="Previous piece">←</button>
    <button type="button" class="vw-nav vw-next" aria-label="Next piece">→</button>`;
  document.body.append(root);
  const $ = (s) => root.querySelector(s);
  const bg = $('.vw-bg'), fig = $('.vw-fig'), box = $('.vw-box'), closeBtn = $('.vw-close');
  let current = -1, opener = null;

  const tileFor = (i) => document.querySelector(`.mw-tile[data-i="${i}"]`);
  const pad = (n) => String(n).padStart(2, '0');

  // Fit the box to the piece's shape within the screen (until it loads, its `shape`, or 4:5).
  function fit(aspect) {
    const maxW = innerWidth * (innerWidth < 700 ? 0.92 : 0.8), maxH = innerHeight * 0.74;
    const w = Math.min(maxW, maxH * aspect);
    box.style.width = `${w}px`;
    box.style.height = `${w / aspect}px`;
  }

  const film = (open) => dispatchEvent(new CustomEvent('film', { detail: { open } })); // hushes the music (sound.js)

  function render(i) {
    const it = items[i];
    box.querySelector('video')?.pause();
    let media;
    if (it.src && isVideo(it)) {
      media = document.createElement('video');
      Object.assign(media, { src: it.src, controls: true, autoplay: true, loop: true, playsInline: true });
      if (it.poster) media.poster = it.poster;
      media.addEventListener('loadedmetadata', () => fit(media.videoWidth / media.videoHeight), { once: true });
    } else if (it.src) {
      media = document.createElement('img');
      Object.assign(media, { src: it.src, alt: it.title });
      media.addEventListener('load', () => fit(media.naturalWidth / media.naturalHeight), { once: true });
    } else {
      media = document.createElement('div');
      media.className = 'vw-ph';
      media.style.background = artBackground(i);
      media.innerHTML = `<span>${isVideo(it) ? '▶&nbsp; Your video goes here' : 'Your image goes here'}</span>`;
    }
    box.replaceChildren(media);
    film(media.tagName === 'VIDEO');
    fit(it.shape ?? 4 / 5);
    $('.vw-count').textContent = `${pad(i + 1)} / ${pad(items.length)}`;
    $('.vw-title').textContent = it.title;
    $('.vw-kind').textContent = it.kind;
    current = i;
  }

  // Offset and scale that put the box exactly over a tile (for the grow / shrink animation).
  function fromTile(tile) {
    const t = tile?.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (!t || t.bottom < 0 || t.top > innerHeight) return { x: 0, y: 40, scale: 0.9 };
    return {
      x: t.left + t.width / 2 - (b.left + b.width / 2),
      y: t.top + t.height / 2 - (b.top + b.height / 2),
      scale: Math.max(t.width / b.width, t.height / b.height),
    };
  }

  function open(i, tile) {
    opener = tile;
    render(i);
    root.hidden = false;
    document.documentElement.classList.add('vw-open');
    dispatchEvent(new CustomEvent('viewer', { detail: { open: true } }));
    closeBtn.focus({ preventScroll: true });
    if (reduce) return;
    gsap.killTweensOf([bg, box, fig, root]);
    gsap.fromTo(bg, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: 'power2.out' });
    gsap.fromTo(box, fromTile(tile), { x: 0, y: 0, scale: 1, duration: 0.7, ease: 'expo.out' });
    gsap.fromTo(root.querySelectorAll('figcaption, .vw-close, .vw-nav'), { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.5, delay: 0.25, stagger: 0.04, ease: 'power2.out' });
  }

  function close() {
    if (root.hidden) return;
    box.querySelector('video')?.pause();
    film(false);
    const done = () => {
      root.hidden = true;
      box.replaceChildren();
      document.documentElement.classList.remove('vw-open');
      dispatchEvent(new CustomEvent('viewer', { detail: { open: false } }));
      (tileFor(current) || opener)?.focus({ preventScroll: true });
    };
    if (reduce) return done();
    gsap.killTweensOf([bg, box]);
    gsap.to(root.querySelectorAll('figcaption, .vw-close, .vw-nav'), { opacity: 0, duration: 0.2 });
    gsap.to(bg, { opacity: 0, duration: 0.45, delay: 0.1, ease: 'power2.in' });
    gsap.to(box, { ...fromTile(tileFor(current)), duration: 0.5, ease: 'power3.inOut', onComplete: done });
  }

  function step(d) {
    const i = (current + d + items.length) % items.length;
    if (reduce) return render(i);
    gsap.to(box, {
      opacity: 0, x: -d * 40, duration: 0.2, ease: 'power2.in',
      onComplete: () => {
        render(i);
        gsap.fromTo(box, { opacity: 0, x: d * 40 }, { opacity: 1, x: 0, duration: 0.45, ease: 'power3.out' });
      },
    });
  }

  document.getElementById('artGrid').addEventListener('click', (e) => {
    const tile = e.target.closest('.mw-tile');
    if (tile) open(+tile.dataset.i, tile);
  });
  bg.addEventListener('click', close);
  closeBtn.addEventListener('click', close);
  $('.vw-prev').addEventListener('click', () => step(-1));
  $('.vw-next').addEventListener('click', () => step(1));
  addEventListener('resize', () => { if (!root.hidden) fit(box.offsetWidth / box.offsetHeight); });
  addEventListener('keydown', (e) => {
    if (root.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'Tab') { // keep keyboard focus inside the viewer
      const f = [...root.querySelectorAll('button, video')];
      const k = f.indexOf(document.activeElement);
      if (e.shiftKey ? k <= 0 : k === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    }
  });
}
