// Placeholder gallery tiles. Replace with real media later.
const PAL = [
  ['#b9a8ff', '#f3c6de'], ['#8fb0ff', '#d6f0ff'], ['#f2b8d2', '#c4b5ff'],
  ['#a6e3ff', '#9e86e6'], ['#d7c2ff', '#ffd9ec'], ['#7f8cff', '#f7c9e8'],
];

// Digital Art: your images and videos. Each piece is { title, kind, type, src, poster, from, shape }.
//   type    'image' or 'video' (sets the placeholder icon; with src it is worked out from the file name)
//   src     the file, e.g. '/art/my-film.mp4' or '/art/my-image.jpg' (put files in public/art/)
//   poster  still for a video, shown until it plays (with one, the video itself loads only when it's played)
//   from    seconds into the video where the wall's preview starts (match it to the poster)
//   shape   width / height, so the viewer opens at the right shape before the file has loaded
// To add a piece, add a line: the first two hang either side of the heading, the next four above and below it. More
// than six show on phones and in the viewer.
export const ART = [
  { title: 'Butterflies in my stomach', kind: 'Animated poem', src: '/art/butterflies.mp4', poster: '/art/butterflies.webp', from: 8.6, shape: 9 / 16 },
  { title: 'White Christmas', kind: 'Animated advent calendar', src: '/art/white-christmas.mp4', poster: '/art/white-christmas.webp', from: 23.6, shape: 9 / 16 },
];

// The ring has six places. Those without a piece yet stay a soft colour that says "Coming soon" and does not open.
// (Add pieces to ART and they fill up by themselves.)
const PLACES = 6;

export const isVideo = (it) => (it.src ? /\.(mp4|webm|mov|m4v)$/i.test(it.src) : it.type === 'video');

// Placeholder background for artwork number i, as CSS.
export function artBackground(i) {
  const { a, b, x, y, angle } = artGradient(i);
  return `radial-gradient(70% 60% at ${x}% ${y}%,${b},transparent 70%),linear-gradient(${angle}deg,${a},#14122a)`;
}

// The Digital Art wall: one button per piece; clicking opens the viewer (viewer.js).
const DIM = [0.62, 0.5, 0.7, 0.55, 0.66, 0.48, 0.6, 0.72, 0.52, 0.64, 0.58, 0.7, 0.5, 0.62]; // varied, like prints in a dark room

// stills load as the wall comes near, so they never compete with the flower for the first download
const stills = new IntersectionObserver((list) => {
  for (const { target: v, isIntersecting } of list) if (isIntersecting) { v.poster = v.dataset.poster; stills.unobserve(v); }
}, { rootMargin: '250% 0px' });

export function fillArtWall(id, list) {
  const el = document.getElementById(id);
  const tiles = list.map((it, i) => {
    const video = isVideo(it);
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'mw-tile';
    tile.dataset.i = i;
    tile.style.setProperty('--dim', DIM[i % DIM.length]);
    tile.setAttribute('aria-label', `Open ${it.title} (${video ? 'video' : 'image'})`);
    let media;
    if (it.src && video) {
      media = document.createElement('video');
      Object.assign(media, { src: it.src, muted: true, loop: true, playsInline: true, preload: it.poster ? 'none' : 'metadata' });
      if (it.poster) { media.dataset.poster = it.poster; stills.observe(media); }
      if (it.from) media.currentTime = it.from;
      tile.addEventListener('pointerenter', () => media.play().catch(() => {}));
      tile.addEventListener('pointerleave', () => media.pause());
    } else if (it.src) {
      media = document.createElement('img');
      Object.assign(media, { src: it.src, alt: '', loading: 'lazy', decoding: 'async' });
    } else {
      media = document.createElement('div');
      media.style.background = artBackground(i);
    }
    media.className = 'mw-media';
    const cap = document.createElement('span');
    cap.className = 'mw-cap';
    cap.innerHTML = '<b></b><span></span>';
    cap.firstChild.textContent = it.title;
    cap.lastChild.textContent = it.kind;
    tile.append(media, cap);
    if (video) tile.insertAdjacentHTML('beforeend', '<span class="mw-play" aria-hidden="true"></span>');
    return tile;
  });
  for (let i = tiles.length; i < PLACES; i++) {
    const soon = document.createElement('div');
    soon.className = 'mw-tile mw-soon';
    soon.style.setProperty('--dim', DIM[i % DIM.length]);
    soon.innerHTML = '<div class="mw-media"></div><span>Coming soon</span>';
    soon.firstChild.style.background = artBackground(i);
    tiles.push(soon);
  }
  el.replaceChildren(...tiles);
}

// Side Projects: [title, kind, cover image, page, cover video]. The video is short, silent and loops while the card is
// on screen; the image is its first frame, shown until it plays. A project with no page yet leaves the last three out.
export const SIDE = [
  ['Never Flush Wipes', 'Multiplayer arcade game', '/side/never-flush-wipes/card.webp', '/side/never-flush-wipes/', '/side/never-flush-wipes/cover.mp4'],
  ['The Land of No Man', 'AI animation', '/side/land-of-no-man/cover.webp', '/side/land-of-no-man/', '/side/land-of-no-man/cover.mp4'],
];

// "Still growing", under Side Projects: [title, kind]. When one is finished, move its line up into SIDE and give it a
// cover and a page. With none left, the row disappears.
export const GROWING = [
  ['Fragments', 'Collage journal web app'],
  ['Answer-book Bottle', 'Mini-tool'],
];

// closed lily buds in the garden's fine lines: the second is a little further along, its petals starting to part
const BUDS = [
  '<path d="M31 95C30 78 34 64 35 50"/><path d="M31 80C22 76 15 66 13 54C23 58 30 67 31 80Z"/><path d="M35 50C27 43 26 27 38 8C46 27 45 43 35 50Z"/><path d="M35 50C34 37 35 23 38 8"/>',
  '<path d="M34 95C36 80 30 66 30 52"/><path d="M34 76C43 72 50 62 52 50C42 54 35 63 34 76Z"/><path d="M30 52C20 44 16 28 20 8C28 18 32 30 30 52Z"/><path d="M30 52C40 45 45 29 43 10C34 19 29 32 30 52Z"/><path d="M24 16C27 10 30 6 32 3C35 7 38 11 39 15"/>',
];

export function fillGrowing(id, list) {
  const el = document.getElementById(id);
  el.hidden = !list.length;
  el.querySelector('ul').replaceChildren(...list.map(([title, kind], i) => {
    const li = document.createElement('li');
    li.innerHTML = `<svg viewBox="0 0 64 96" aria-hidden="true">${BUDS[i % BUDS.length].replaceAll('<path', '<path pathLength="1"')}</svg><div><b></b><span></span></div>`;
    li.querySelector('b').textContent = title;
    li.querySelector('span').textContent = kind;
    return li;
  }));
  // the lines draw themselves once, as the row comes into view
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.classList.add('to-draw');
  new IntersectionObserver(([e], seen) => {
    if (e.isIntersecting) { el.classList.add('drawn'); seen.disconnect(); }
  }, { rootMargin: '0px 0px -12% 0px' }).observe(el);
}

// The placeholder colours for artwork number i (shared with the hero frames).
export function artGradient(i) {
  const [a, b] = PAL[i % PAL.length];
  return { a, b, x: 20 + ((i * 37) % 60), y: 20 + ((i * 53) % 50), angle: 140 + i * 25 };
}

// Moving covers: one plays at a time (two at once halve the frame rate): the card under the mouse, or else the first on
// screen. The others hold their frame. A film loads the first time it plays (stills for reduced motion).
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, films = [], onScreen = new Set();
let over = null, playing = null;
function playOne() {
  const want = over ?? films.find((v) => onScreen.has(v)) ?? null;
  if (want === playing) return;
  playing?.pause();
  playing = want;
  want?.play().catch(() => {});
}
const covers = still ? null : new IntersectionObserver((list) => {
  for (const { target: v, isIntersecting } of list) if (isIntersecting) onScreen.add(v); else onScreen.delete(v);
  playOne();
}, { threshold: 0.6 });

function makeTile([title, kind, image, page, video], i) {
  const card = document.createElement('a');
  card.className = 'card';
  card.href = page || '#';
  // so the browser's Back button returns to Side Projects, not to the top of the page
  if (page) card.addEventListener('click', () => history.replaceState(null, '', '#side'));
  const art = document.createElement('div');
  art.className = 'art';
  art.style.background = image ? `center / cover no-repeat url("${image}")` : artBackground(i);
  if (video && covers) {
    const v = document.createElement('video');
    Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'none', poster: image, src: video });
    v.setAttribute('aria-hidden', 'true');
    art.append(v);
    films.push(v);
    covers.observe(v);
    card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { over = v; playOne(); } });
    card.addEventListener('pointerleave', () => { over = null; playOne(); });
  }
  const meta = document.createElement('div');
  meta.className = 'meta';
  const t = document.createElement('b'); t.textContent = title;
  if (/[\u3400-\u9fff]/.test(title)) t.lang = 'zh'; // so screen readers read Chinese titles in Chinese
  const k = document.createElement('span'); k.textContent = kind;
  meta.append(t, k);
  card.append(art, meta);
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    card.style.setProperty('--x', ((e.clientX - r.left) / r.width) * 100 + '%');
    card.style.setProperty('--y', ((e.clientY - r.top) / r.height) * 100 + '%');
  });
  return card;
}

export function fillGrid(id, list, offset = 0) {
  const el = document.getElementById(id);
  el.replaceChildren(...list.map((item, i) => makeTile(item, i + offset)));
}
