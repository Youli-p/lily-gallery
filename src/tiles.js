// Placeholder gallery tiles. Replace with real media later.
const PAL = [
  ['#b9a8ff', '#f3c6de'], ['#8fb0ff', '#d6f0ff'], ['#f2b8d2', '#c4b5ff'],
  ['#a6e3ff', '#9e86e6'], ['#d7c2ff', '#ffd9ec'], ['#7f8cff', '#f7c9e8'],
];

export const ART = [
  ['Lost Blue-White Country', 'Travel film'],
  ['Yolo, digital traveller', 'AI character'],
  ['Godzilla Said', 'Motion poster'],
  ['Baby Lamb', 'Character IP'],
  ['Glass Lily', '3D study'],
  ['Night Garden', 'Animation loop'],
];

export const SIDE = [
  ['Fragments', 'Collage journal web app'],
  ['Answer-book Bottle', 'Rednote mini-tool'],
  ['哥斯拉说', 'Essay column'],
];

function makeTile([title, kind], i) {
  const [a, b] = PAL[i % PAL.length];
  const x = 20 + ((i * 37) % 60), y = 20 + ((i * 53) % 50);
  const card = document.createElement('a');
  card.className = 'card';
  card.href = '#';
  const art = document.createElement('div');
  art.className = 'art';
  art.style.background = `radial-gradient(70% 60% at ${x}% ${y}%,${b},transparent 70%),linear-gradient(${140 + i * 25}deg,${a},#14122a)`;
  const meta = document.createElement('div');
  meta.className = 'meta';
  const t = document.createElement('b'); t.textContent = title;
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
