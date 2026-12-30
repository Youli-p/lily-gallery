// Placeholder gallery tiles. Replace with real media later.
const PAL = [
  ['#b9a8ff', '#f3c6de'], ['#8fb0ff', '#d6f0ff'], ['#f2b8d2', '#c4b5ff'],
  ['#a6e3ff', '#9e86e6'], ['#d7c2ff', '#ffd9ec'], ['#7f8cff', '#f7c9e8'],
];

// Digital Art: your images and videos. Each piece is { title, kind, type, src, poster, from, shape }.
//   type    'image' or 'video' (sets the placeholder icon; with src it is worked out from the file name)
//   src     the file, e.g. '/art/glass-lily.mp4' or '/art/yolo.jpg' (put files in public/art/)
//   poster  still for a video, shown until it plays (with one, the video itself loads only when it's played)
//   from    seconds into the video where the wall's preview starts (match it to the poster)
//   shape   width / height, so the viewer opens at the right shape before the file has loaded
// To add a piece, add a line. One or two pieces hang as large upright frames either side of the heading; from three
// on, the wall becomes a ring of up to 6 smaller square ones around it (.mw-tile:nth-child in style.css); more still
// show on phones and in the viewer. Leave src out and a coloured placeholder shows instead.
export const ART = [
  { title: 'Butterflies in my stomach', kind: 'Animated poem', src: '/art/butterflies.mp4', poster: '/art/butterflies.jpg', from: 8.6, shape: 9 / 16 },
  { title: 'White Christmas', kind: 'Animated advent calendar', src: '/art/white-christmas.mp4', poster: '/art/white-christmas.jpg', from: 23.6, shape: 9 / 16 },
  // waiting for their files:
  // { title: 'Lost Blue-White Country', kind: 'Travel film', type: 'video' },
  // { title: 'Yolo, digital traveller', kind: 'AI character', type: 'image' },
  // { title: 'Godzilla Said', kind: 'Motion poster', type: 'video' },
  // { title: 'Baby Lamb', kind: 'Character IP', type: 'image' },
  // { title: 'Glass Lily', kind: '3D study', type: 'video' },
  // { title: 'Night Garden', kind: 'Animation loop', type: 'video' },
];

export const isVideo = (it) => (it.src ? /\.(mp4|webm|mov|m4v)$/i.test(it.src) : it.type === 'video');

// Placeholder background for artwork number i, as CSS.
export function artBackground(i) {
  const { a, b, x, y, angle } = artGradient(i);
  return `radial-gradient(70% 60% at ${x}% ${y}%,${b},transparent 70%),linear-gradient(${angle}deg,${a},#14122a)`;
}

// The Digital Art wall: one button per piece; clicking opens the viewer (viewer.js).
const DIM = [0.62, 0.5, 0.7, 0.55, 0.66, 0.48, 0.6, 0.72, 0.52, 0.64, 0.58, 0.7, 0.5, 0.62]; // varied, like prints in a dark room

export function fillArtWall(id, list) {
  const el = document.getElementById(id);
  el.closest('.mw').classList.toggle('few', list.length < 3);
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
      if (it.poster) media.poster = it.poster;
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
  el.replaceChildren(...tiles);
}

// Side Projects: [title, kind, cover image, page]. A project with no page yet leaves the last two out.
export const SIDE = [
  ['Never Flush Wipes', 'Multiplayer arcade game', '/side/never-flush-wipes/cover.webp', '/side/never-flush-wipes/'],
  ['Fragments', 'Collage journal web app'],
  ['Answer-book Bottle', 'Rednote mini-tool'],
  ['哥斯拉说', 'Essay column'],
];

// The placeholder colours for artwork number i (shared with the hero frames).
export function artGradient(i) {
  const [a, b] = PAL[i % PAL.length];
  return { a, b, x: 20 + ((i * 37) % 60), y: 20 + ((i * 53) % 50), angle: 140 + i * 25 };
}

function makeTile([title, kind, image, page], i) {
  const card = document.createElement('a');
  card.className = 'card';
  card.href = page || '#';
  // so the browser's Back button returns to Side Projects, not to the top of the page
  if (page) card.addEventListener('click', () => history.replaceState(null, '', '#side'));
  const art = document.createElement('div');
  art.className = 'art';
  art.style.background = image ? `center / cover no-repeat url("${image}")` : artBackground(i);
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
