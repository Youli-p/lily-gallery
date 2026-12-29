import * as THREE from 'three';

// The heart of the lily, drawn as a real one grows: six fine filaments curving outward from the throat, each with a slim,
// two-lobed anther balanced on its tip, and one longer style ending in a small three-lobed stigma.
// (The model's own came as one crumpled piece; lily.js hides it.) All sizes are in the model's units: a petal is ~0.45.
const S = {
  throat: [0.03, 0.535, -0.06],     // where they grow from
  axis: [-0.16, 0.06, 1],           // the way the flower faces
  lift: [-0.02, 0.085, 0],          // they arch up a little toward the light
  filament: { length: 0.31, spread: 0.27, foot: 0.004, tip: 0.002 },
  anther: { length: 0.062, width: 0.0062, bend: 0.14 },
  style: { length: 0.4, foot: 0.0054, tip: 0.0036, stigma: 0.0098 },
  bud: { filament: 0.25, style: 0.33 }, // lengths while the flower is closed, all gathered into a straight, narrow sheaf
};
const ROUND = 10, ALONG = 26;       // how finely each is made

const v3 = (a) => new THREE.Vector3(...a);
const A = v3(S.axis).normalize(), U = new THREE.Vector3(1, 0, 0).addScaledVector(A, -A.x).normalize(), V = A.clone().cross(U);
const O = v3(S.throat), LIFT = v3(S.lift);

// a rounded shape along a path: at(t) its middle, wide(t, angle) its radius. `bud` picks the closed or the open shape
function tube(out, make, pollen) {
  const from = out.count;
  for (const bud of [0, 1]) {
    const { at, wide } = make(bud), side = new THREE.Vector3(), t1 = new THREE.Vector3(), other = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i <= ALONG; i++) {
      const t = 0.5 - 0.5 * Math.cos((i / ALONG) * Math.PI), m = at(t); // closer together at the ends, so they round off
      t1.copy(at(Math.min(1, t + 0.01))).sub(at(Math.max(0, t - 0.01))).normalize();
      if (!i) side.copy(Math.abs(t1.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : U);
      side.addScaledVector(t1, -side.dot(t1)).normalize(); // carried along, so it never twists
      other.crossVectors(t1, side);
      for (let j = 0; j <= ROUND; j++) {
        const a = (j / ROUND) * Math.PI * 2, r = wide(t, a);
        p.copy(m).addScaledVector(side, Math.cos(a) * r).addScaledVector(other, Math.sin(a) * r);
        (bud ? out.bud : out.open).push(p.x, p.y, p.z);
        if (!bud) { out.pollen.push(typeof pollen === 'function' ? pollen(t) : pollen); out.count++; }
      }
    }
  }
  const row = ROUND + 1;
  for (let i = 0; i < ALONG; i++) for (let j = 0; j < ROUND; j++) {
    const k = from + i * row + j;
    out.index.push(k, k + 1, k + row, k + 1, k + row + 1, k + row);
  }
}

export function makeStamens() {
  const out = { open: [], bud: [], pollen: [], index: [], count: 0 };
  let n = 11; const rnd = () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; // the same flower every time
  const vary = (x) => 1 + (rnd() * 2 - 1) * x;
  const F = S.filament, N = S.anther;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3 + (rnd() - 0.5) * 0.3, e = U.clone().multiplyScalar(Math.cos(a)).addScaledVector(V, Math.sin(a));
    const round = A.clone().cross(e), long = F.length * vary(0.09), spread = F.spread * vary(0.16), swirl = (rnd() - 0.5) * 0.16;
    const path = (bud) => (t) => bud
      ? O.clone().addScaledVector(A, S.bud.filament * t).addScaledVector(e, 0.006 + 0.012 * t)
      : O.clone().addScaledVector(A, long * (t - 0.16 * t ** 3)).addScaledVector(e, 0.008 + long * spread * t ** 1.9)
        .addScaledVector(round, long * swirl * t * t).addScaledVector(LIFT, t * t);
    tube(out, (bud) => ({ at: path(bud), wide: (t) => F.foot + (F.tip - F.foot) * t }), (t) => Math.max(0, t - 0.93) * 6);
    // the anther sits across its filament, held at the middle, each at its own angle, curved a little like a crescent
    const across = round.clone().multiplyScalar(rnd() < 0.5 ? 1 : -1).addScaledVector(e, 0.7 * (rnd() - 0.2)).addScaledVector(A, 0.55 * (rnd() - 0.15)).normalize();
    const size = N.length * vary(0.1);
    tube(out, (bud) => {
      const tip = path(bud)(1), before = path(bud)(0.97), way = tip.clone().sub(before).normalize(), d = bud ? way : across;
      const back = way.clone().addScaledVector(d, -way.dot(d)).normalize();
      return {
        at: (t) => { const s = t * 2 - 1; return tip.clone().addScaledVector(d, (s * size) / 2 + (bud ? size / 2 : 0)).addScaledVector(back, bud ? 0 : -N.bend * size * s * s + N.width * 0.6); },
        wide: (t, q) => N.width * (bud ? 0.75 : 1) * Math.max(0, 1 - (t * 2 - 1) ** 2) ** 0.42 * (0.9 - 0.2 * Math.cos(2 * q)), // two soft lobes
      };
    }, 1);
  }
  const Y = S.style, sway = V.clone().multiplyScalar(0.02).addScaledVector(U, -0.03);
  tube(out, (bud) => ({
    at: (t) => O.clone().addScaledVector(A, (bud ? S.bud.style : Y.length) * t).addScaledVector(sway, bud ? 0 : t * t).addScaledVector(LIFT, bud ? 0 : 1.25 * t ** 2.2),
    wide: (t, q) => {
      const stem = Y.foot + (Y.tip - Y.foot) * t, k = Math.max(0, (t - 0.94) / 0.06);
      return Math.max(stem * Math.sqrt(Math.max(0, 1 - k ** 6)), k ? Y.stigma * (1 + 0.2 * Math.cos(3 * q)) * Math.sqrt(Math.max(0, 1 - (2 * k - 1) ** 2)) : 0);
    },
  }), (t) => Math.max(0, t - 0.9) * 4);

  const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k);
  g.setAttribute('position', f(out.open, 3)); g.setAttribute('pollen', f(out.pollen, 1)); g.setIndex(out.index);
  g.computeVertexNormals();
  g.morphAttributes.position = [f(out.bud, 3)];
  return g;
}
