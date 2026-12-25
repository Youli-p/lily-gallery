// Works out the order the garden's lines are drawn in (src/garden.js), from the footer's lily field pictures:
// for every pixel, how far a pen has travelled along the lines to reach it, from the roots at the bottom edge,
// starting under the flower in the middle and spreading outward. Saved as a small grey picture (black first, white last).
// Run on a Mac (it uses sips):  node tools/make_garden_order.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'garden-'));
// one name (lily-field or lily-field-sm) does just that picture; none does both
for (const name of process.argv[2] ? [process.argv[2]] : ['lily-field', 'lily-field-sm']) {
  const src = `${name}.webp`, out = `${name}-order.jpg`;
  const bmp = join(dir, 'in.bmp');
  execFileSync('sips', ['-s', 'format', 'bmp', '-Z', '1000', `public/assets/${src}`, '--out', bmp], { stdio: 'ignore' });
  const b = readFileSync(bmp), off = b.readUInt32LE(10), W = b.readInt32LE(18), h = b.readInt32LE(22), H = Math.abs(h);
  const bpp = b.readUInt16LE(28) / 8, row = Math.ceil((W * bpp) / 4) * 4;
  const lum = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = off + (h > 0 ? H - 1 - y : y) * row + x * bpp;
    lum[y * W + x] = (b[o] + b[o + 1] + b[o + 2]) / 3;
  }
  // a line is brighter than what surrounds it, however faint: compare each pixel with its neighbourhood
  const cost = new Float32Array(W * H), R = 5;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let sum = 0, n = 0;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const X = x + i, Y = y + j;
      if (X >= 0 && Y >= 0 && X < W && Y < H) { sum += lum[Y * W + X]; n++; }
    }
    const line = Math.min(1, Math.max(0, (lum[y * W + x] - sum / n) / (2 + 0.25 * sum / n)));
    cost[y * W + x] = 1 + 9 * (1 - line) ** 2;
  }
  // shortest way along the lines from the bottom edge (Dijkstra, with a heap)
  const D = new Float64Array(W * H).fill(Infinity), heap = [];
  const push = (d, i) => { let k = heap.push([d, i]) - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[c], heap[k]] = [heap[k], heap[c]]; k = c; } } return top; };
  for (let x = 0; x < W; x++) { const i = (H - 1) * W + x; D[i] = Math.abs(x - W / 2) * 0.8; push(D[i], i); }
  while (heap.length) {
    const [d, i] = pop(); if (d > D[i]) continue;
    const x = i % W, y = (i / W) | 0;
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const X = x + k, Y = y + j; if ((!j && !k) || X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const q = Y * W + X, e = d + (j && k ? 1.414 : 1) * (cost[i] + cost[q]) / 2;
      if (e < D[q]) { D[q] = e; push(e, q); }
    }
  }
  // spread evenly over time, counting only the part of the picture that has flowers
  const lit = []; for (let i = W * Math.round(H * 0.3); i < W * H; i++) if (cost[i] < 5) lit.push(D[i]);
  lit.sort((a, c) => a - c);
  const rank = (d) => { let lo = 0, hi = lit.length; while (lo < hi) { const m = (lo + hi) >> 1; if (lit[m] < d) lo = m + 1; else hi = m; } return lo / lit.length; };
  const o = Buffer.alloc(54 + Math.ceil(W * 3 / 4) * 4 * H), r = Math.ceil(W * 3 / 4) * 4;
  o.write('BM'); o.writeUInt32LE(o.length, 2); o.writeUInt32LE(54, 10); o.writeUInt32LE(40, 14); o.writeInt32LE(W, 18); o.writeInt32LE(H, 22); o.writeUInt16LE(1, 26); o.writeUInt16LE(24, 28);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o.fill(Math.round(rank(D[y * W + x]) * 255), 54 + (H - 1 - y) * r + x * 3, 54 + (H - 1 - y) * r + x * 3 + 3);
  const tmp = join(dir, 'out.bmp'); writeFileSync(tmp, o);
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '72', tmp, '--out', `public/assets/${out}`], { stdio: 'ignore' });
  console.log(out, W, H);
}
