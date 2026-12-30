import * as THREE from 'three';

// "Dancing in Chains", told with the flower, as a real hanging chain: each chain is a string of points kept a
// link's length apart, pulled down by gravity, slowed by damping, and kept out of the flower (an invisible capsule
// round its neck and a ball round its bloom), so it sags, drapes and swings like metal. Scrolling only moves the
// chain's two ends, never its shape:
//   hero, 01: the top chain hangs from just outside the top-left corner to just outside the top-right one, drawn
//      fairly taut, so only the low middle of its curve dips into view along the top edge; the bottom-right
//      chain hangs in its corner;
//   02 the constraint (bind 0 → 1): more chain is paid out at the top left, so with both ends still held at the
//      corners the middle drops lower across the screen, sagging under its own weight;
//   03 the rhythm: the chain is reeled back in (bind → 0) and strains taut again, back where it was in the hero;
//   (in 02 the top chain's middle drops past the middle of the screen; the bottom-right one sags out of its corner)
//   04 onward: they stay as in the hero (they leave with the flower on the way to Digital Art).
// The chain's free end is carried like a weight on a hand: a damped spring pulls it toward where scroll puts it,
// so it has momentum, trails a little and settles, and the chain hanging from it swings with it. The cursor is
// like a fingertip on heavy metal: it nudges the links it passes, so a chain sways and settles back; the links near
// it catch a little light; and the ends lean very slightly after it.
// Chain is fed out of (and back into) the off-screen corner as the distance it has to cover changes, like chain
// paid out through a hawse hole, so its links never stretch.

const CHAIN = {
  runs: [
    // a, b: where its two ends are held (screen position: -1..1 across, -1..1 up; past ±1 is off screen).
    // dip: how far down the screen its lowest point hangs (0 = top edge, 1 = bottom), at rest (hero, 03) and bound
    // (02); the chain gets the length that hangs it there, on any screen shape. slack: or, a fixed extra length
    // 02 is the turn of the story (reality draws its lines), so the chains move a long way: the top one drops past
    // the middle of the screen, right across the flower, and the bottom-right one sags out of its corner
    { a: [-1.08, 1.12], b: [1.08, 1.12], dip: [0.1, 0.6], at: 0 },        // across the top, corner to corner
    { a: [1.12, -0.46], b: [0.5, -1.12], slack: [1.12, 1.55], at: Math.PI }, // bottom right
  ],
  points: 220,              // most points per chain (chain held in reserve off screen included)
  // the neck, in the flower's own space (from lily.js: base ≈ (0.07, 0, 0.1), the bloom opens toward +z)
  neck: { base: [0.07, 0.0, 0.1], dir: [0.15, -0.35, -0.92], length: 0.9, radius: 0.09 },
  bloom: { centre: [-0.05, 0.25, 0.85], radius: 0.62 },
  // heavy metal: strong gravity, lots of damping, barely any breeze; its ends follow slowly (follow, per second)
  gravity: 5.0, damping: 0.955, iterations: 28, wind: 0.04, follow: 1.6,
  spring: { k: 10, damp: 0.75 },  // the free end: stiffness (per s²), and damping (1 = no overshoot)
  // the cursor. radius: how close it reaches (world units, from your line of sight,
  // so it finds a chain however far in front of the flower it hangs); soft, max: how it presses links
  // aside (share of the way out each step, and the most per step); grip: how much a passing cursor carries links
  // along (0–1 per step); top: its fastest useful speed; lean: how far the ends follow it; glint: the light on
  // links near it; lift: how much of that may be upward. Gravity moves a link 0.00035 a step, so with max × lift below
  // that the chain keeps its weight: it is nudged and swings, never thrown
  cursor: { radius: 0.4, soft: 0.12, max: 0.0008, grip: 0.08, top: 2.2, lift: 0.2, lean: 0.04, glint: 0.4 },
  link: { len: 0.12, width: 0.05, tube: 0.0075 },
  sway: { angle: 0.06, speed: 1.1 },
  opacity: 0.85,
};

// one link: a closed stadium-shaped loop of wire
class LinkPath extends THREE.Curve {
  constructor(len, width) { super(); this.r = width / 2; this.s = Math.max(0, len - width) / 2; }
  getPoint(u, out = new THREE.Vector3()) {
    const { r, s } = this, per = 4 * s + 2 * Math.PI * r;
    let d = u * per;
    if (d < 2 * s) return out.set(-s + d, -r, 0);
    d -= 2 * s;
    if (d < Math.PI * r) { const a = -Math.PI / 2 + d / r; return out.set(s + r * Math.cos(a), r * Math.sin(a), 0); }
    d -= Math.PI * r;
    if (d < 2 * s) return out.set(s - d, r, 0);
    d -= 2 * s;
    const a = Math.PI / 2 + d / r;
    return out.set(-s + r * Math.cos(a), r * Math.sin(a), 0);
  }
}

// the rock of the rhythm: the flower and the chains share it
export const chainSway = (t, rhythm) => Math.sin(t * CHAIN.sway.speed) * CHAIN.sway.angle * rhythm;

const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export function createChains(lily, { reduce }) {
  const { scene, cam, flower } = lily;
  const L = CHAIN.link, step = L.len - L.tube * 3.6; // spacing of the points: one link each
  const geo = new THREE.TubeGeometry(new LinkPath(L.len, L.width), 64, L.tube, 8, true);
  // smoky lilac glass with a bright edge
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x1c1830, roughness: 0.2, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.14,
    envMapIntensity: 1.0, transparent: true, opacity: CHAIN.opacity,
  });
  const glint = { uRay: { value: new THREE.Vector3(0, 0, 1) }, uGlint: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, glint);
    sh.vertexShader = 'uniform vec3 uRay; varying float vNear;\n' + sh.vertexShader;
    sh.fragmentShader = 'uniform float uGlint; varying float vNear;\n' + sh.fragmentShader;
    // The chains are drawn in front of the flower, as the top layer. They hang at the flower's depth (so they
    // keep their size and swing), but their depth is squeezed into the slice nearest the camera: they always win
    // over the flower, and the links still sit in front of and behind one another, so they still interlock.
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      gl_Position.z = mix(gl_Position.z, -gl_Position.w, 0.9);
      vec3 toPT = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz - cameraPosition;
      toPT -= uRay * dot(toPT, uRay);
      vNear = exp(-dot(toPT, toPT) * 5.0);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);
      gl_FragColor.rgb += vec3(0.82, 0.76, 1.0) * (fres * 0.45 + (0.25 + fres) * vNear * uGlint);`);
  };
  const NP = CHAIN.points;
  const runs = CHAIN.runs.map((run) => {
    const mesh = new THREE.InstancedMesh(geo, mat, NP);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5; // after the flower
    scene.add(mesh);
    return { ...run, mesh, p: Array.from({ length: NP }, () => new THREE.Vector3()),
      q: Array.from({ length: NP }, () => new THREE.Vector3()), active: 0, started: false };
  });

  const NK = CHAIN.neck, BL = CHAIN.bloom;
  const neckBase = new THREE.Vector3(...NK.base), axis = new THREE.Vector3(...NK.dir).normalize();
  const ray = new THREE.Vector3(), right = new THREE.Vector3(), fwd = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const N0 = new THREE.Vector3(), N1 = new THREE.Vector3(), BC = new THREE.Vector3();
  const A = new THREE.Vector3(), B = new THREE.Vector3(), E = new THREE.Vector3();
  const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), basis = new THREE.Matrix4(), twist = new THREE.Quaternion();
  const ONE = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(1, 0, 0), T = new THREE.Vector3(), Nn = new THREE.Vector3(), M = new THREE.Vector3();
  let scaleW = 1; // flower's world scale (it is 1, but keep collision sizes honest)

  const onScreen = ([x, y], depth, out) => {
    out.set(x, y, 0.5).unproject(cam).sub(cam.position).normalize();
    return out.multiplyScalar(depth / out.dot(fwd)).add(cam.position);
  };
  // from the cursor's line of sight to a point, straight across
  const fromCursor = (p, out) => { out.subVectors(p, cam.position); return out.addScaledVector(ray, -out.dot(ray)); };
  // push a point out of the neck capsule and the bloom ball
  function collide(p) {
    tmp.subVectors(p, N0); tmp2.subVectors(N1, N0);
    const h = Math.min(1, Math.max(0, tmp.dot(tmp2) / tmp2.lengthSq()));
    tmp2.multiplyScalar(h).add(N0);                    // nearest point on the neck's axis
    tmp.subVectors(p, tmp2);
    const rN = NK.radius * scaleW + L.width * 0.5, d = tmp.length();
    if (d < rN && d > 1e-6) p.copy(tmp2).addScaledVector(tmp, rN / d);
    tmp.subVectors(p, BC);
    const rB = BL.radius * scaleW, dB = tmp.length();
    if (dB < rB && dB > 1e-6) p.copy(BC).addScaledVector(tmp, rB / dB);
  }

  // The chain moves in fixed steps of 1/120 s whatever the frame rate: steps of changing size give a hanging chain
  // little kicks (its speed is worked out from the last step), which read as the chain bumping on its own.
  const STEP = 1 / 120;
  let last = 0, acc = 0;
  const PT = new THREE.Vector3(), lastPT = new THREE.Vector3(), ET = new THREE.Vector3(), acc3 = new THREE.Vector3();
  const PV = new THREE.Vector3(), lean = new THREE.Vector2(); // the cursor's speed; how far the ends lean after it
  let seen = false;
  let pointerOn = false, stir = 0; // stir: 1 while the cursor moves, fading to 0 once it rests (a still cursor pushes nothing)
  return function update(t, { show, bind, rhythm, pointer }) {
    const on = show > 0.01;
    for (const r of runs) r.mesh.visible = on;
    if (!on) { last = t; acc = 0; return; }
    mat.opacity = CHAIN.opacity * show;
    flower.updateMatrixWorld();
    cam.updateMatrixWorld();
    cam.getWorldDirection(fwd);
    right.setFromMatrixColumn(cam.matrixWorld, 0);
    scaleW = flower.matrixWorld.getMaxScaleOnAxis();
    N0.copy(neckBase).applyMatrix4(flower.matrixWorld);
    N1.copy(neckBase).addScaledVector(axis, NK.length).applyMatrix4(flower.matrixWorld);
    BC.set(...BL.centre).applyMatrix4(flower.matrixWorld);
    const depth = tmp.setFromMatrixPosition(flower.matrixWorld).sub(cam.position).dot(fwd);
    const dt = Math.min(1 / 30, Math.max(1 / 240, t - last)); last = t;
    acc = Math.min(acc + dt, 4 * STEP + STEP);
    const sub = Math.min(4, Math.floor(acc / STEP)), h = STEP;
    acc -= sub * STEP;
    const e = smooth(bind);
    pointerOn = !!pointer && !reduce;
    if (pointerOn) {
      onScreen([pointer.x, pointer.y], depth, PT);
      if (!seen) { lastPT.copy(PT); seen = true; } // it has just arrived: no speed yet
      const moved = PT.distanceTo(lastPT) > 1e-4;
      PV.lerp(tmp.subVectors(PT, lastPT).divideScalar(dt).clampLength(0, CHAIN.cursor.top), 0.45);
      lastPT.copy(PT);
      stir = moved ? 1 : stir * Math.exp(-dt * 5);
      if (stir < 0.01) pointerOn = false;
    } else { stir = 0; seen = false; PV.set(0, 0, 0); }
    const follow = 1 - Math.exp(-dt * 4), held = pointer && !reduce;
    lean.x += ((held ? pointer.x : 0) - lean.x) * follow; lean.y += ((held ? pointer.y : 0) - lean.y) * follow;
    ray.subVectors(PT, cam.position).normalize();
    glint.uRay.value.copy(ray);
    glint.uGlint.value += ((held ? CHAIN.cursor.glint : 0) - glint.uGlint.value) * follow;

    for (const r of runs) {
      onScreen(r.a, depth, A); onScreen(r.b, depth, B);
      for (const end of [A, B]) end.addScaledVector(right, lean.x * CHAIN.cursor.lean).addScaledVector(cam.up, lean.y * CHAIN.cursor.lean * 0.5);
      // in 03 the ends rock with the flower
      if (!reduce && rhythm > 0) { const s = chainSway(t, rhythm) * 0.6; A.y += s; B.x += s; }
      // the far end: a mass on a damped spring, held at its corner (it moves when the window or the rhythm moves it)
      ET.copy(B);
      if (!r.E) { r.E = ET.clone(); r.V = new THREE.Vector3(); }
      {
        const k = CHAIN.spring.k, c = 2 * Math.sqrt(k) * CHAIN.spring.damp;
        for (let s = 0; s < 4; s++) {
          const hh = dt / 4;
          acc3.subVectors(ET, r.E).multiplyScalar(k).addScaledVector(r.V, -c);
          r.V.addScaledVector(acc3, hh);
          r.E.addScaledVector(r.V, hh);
        }
      }
      E.copy(r.E);
      // how much chain is out: the straight distance plus its slack, which grows in 02. It is paid out of (and
      // reeled back into) the top-left corner slowly, so the middle sinks, and later lifts and strains, by weight
      let slack;
      if (r.dip) {
        // the length of a hanging curve of span w and depth d (a parabola's exact arc length: right for deep U
        // shapes on narrow phone screens too, not only shallow ones)
        onScreen([0, 1 - 2 * (r.dip[0] + (r.dip[1] - r.dip[0]) * e)], depth, tmp2);
        const w = A.distanceTo(E), d = Math.max(1e-4, (A.y + E.y) / 2 - tmp2.y), k = 4 * d / w;
        slack = (0.5 * Math.sqrt(1 + k * k) + Math.asinh(k) / (2 * k));
      } else slack = r.slack[0] + (r.slack[1] - r.slack[0]) * e;
      const need = A.distanceTo(E) * slack;
      const target = Math.min(NP - 2, need / step);
      if (!r.started) { // first frame: lay it out already hanging, so it doesn't fall in from nowhere
        // the depth of a hanging curve that is `slack` times longer than its span (a parabola's arc length)
        const sag = A.distanceTo(E) * Math.sqrt(3 * (need / A.distanceTo(E) - 1) / 8);
        r.active = target;
        const k0 = NP - Math.ceil(r.active) - 1;
        for (let i = 0; i < NP; i++) {
          const u = Math.max(0, (i - k0) / (NP - 1 - k0));
          r.p[i].lerpVectors(A, E, u); r.p[i].y -= Math.sin(Math.PI * u) * sag;
          r.q[i].copy(r.p[i]);
        }
        r.started = true;
      }
      r.active += (target - r.active) * Math.min(1, dt * CHAIN.follow); // paid out / reeled in, slowly
      const k0 = Math.max(0, NP - 1 - Math.ceil(r.active));  // points before k0 are still off screen, at A
      const part = r.active - Math.floor(r.active);           // the link just coming out is part length

      for (let s = 0; s < sub; s++) {
        // move: inertia, gravity and a faint breeze
        const wind = reduce ? 0 : Math.sin(t * 0.7 + r.at) * CHAIN.wind;
        for (let i = k0 + 1; i < NP; i++) {
          const p = r.p[i], q = r.q[i];
          tmp.subVectors(p, q).multiplyScalar(CHAIN.damping);
          if (pointerOn) { // a passing cursor carries the links near it along
            const near = 1 - fromCursor(p, tmp2).length() / CHAIN.cursor.radius;
            if (near > 0) {
              tmp2.copy(PV).multiplyScalar(h); if (tmp2.y > 0) tmp2.y *= CHAIN.cursor.lift;
              tmp.lerp(tmp2, CHAIN.cursor.grip * stir * near);
            }
          }
          q.copy(p);
          p.add(tmp);
          p.y -= CHAIN.gravity * h * h;
          p.addScaledVector(fwd, wind * h * h * 0.3);
          p.x += wind * h * h * 0.2;
        }
        for (let i = 0; i <= k0; i++) { r.p[i].copy(A); r.q[i].copy(A); }
        // keep every link its length, hold the ends, keep clear of the flower
        for (let it = 0; it < CHAIN.iterations; it++) {
          for (let i = k0; i < NP - 1; i++) {
            const a = r.p[i], b = r.p[i + 1];
            const rest = i === k0 ? step * Math.max(0.05, part || 1) : step;
            tmp.subVectors(b, a);
            const d = tmp.length() || 1e-6, diff = (d - rest) / d;
            if (i === k0) b.addScaledVector(tmp, -diff); // the point at the corner is held: only the next one moves
            else { a.addScaledVector(tmp, diff * 0.5); b.addScaledVector(tmp, -diff * 0.5); }
          }
          r.p[k0].copy(A);
          r.p[NP - 1].lerp(E, 0.5);
          // tethers: no point may be farther from either end than the chain between them is long, so a long chain
          // can't stretch under its own weight (the link-by-link pass alone lets a long chain sag like elastic)
          if (it === CHAIN.iterations - 1 || it % 4 === 3) {
            const last = r.p[NP - 1];
            for (let i = k0 + 1; i < NP - 1; i++) {
              const p = r.p[i];
              const la = (i - k0 - 1 + Math.max(0.05, part || 1)) * step, lb = (NP - 1 - i) * step;
              tmp.subVectors(p, A); let d = tmp.length();
              if (d > la) p.copy(A).addScaledVector(tmp, la / d);
              tmp.subVectors(p, last); d = tmp.length();
              if (d > lb) p.copy(last).addScaledVector(tmp, lb / d);
            }
          }
          for (let i = k0 + 1; i < NP - 1; i++) {
            collide(r.p[i]);
            if (pointerOn && it === 0) { // the cursor nudges links aside, gently, once a frame
              fromCursor(r.p[i], tmp);
              const d = tmp.length(), C = CHAIN.cursor;
              if (d < C.radius && d > 1e-6) {
                const t = 1 - d / C.radius; // stronger nearer the middle, fading to nothing at the edge
                if (tmp.y > 0) tmp.y *= C.lift;
                r.p[i].addScaledVector(tmp, stir * Math.min(C.max, (C.radius - d) * C.soft * t) / d);
              }
            }
          }
        }
      }

      // links between consecutive points, every other one turned a quarter so they interlock
      let shown = 0;
      for (let i = k0; i < NP - 1; i++) {
        const a = r.p[i], b = r.p[i + 1];
        if (i === k0 && part && part < 0.5) continue;
        M.addVectors(a, b).multiplyScalar(0.5);
        T.subVectors(b, a); if (T.lengthSq() < 1e-10) continue; T.normalize();
        Nn.crossVectors(fwd, T); if (Nn.lengthSq() < 1e-8) Nn.set(0, 1, 0); Nn.normalize();
        basis.makeBasis(T, Nn, tmp.crossVectors(T, Nn));
        qq.setFromRotationMatrix(basis);
        if (i % 2) qq.multiply(twist.setFromAxisAngle(X, Math.PI / 2));
        m.compose(M, qq, ONE);
        r.mesh.setMatrixAt(shown++, m);
      }
      r.mesh.count = shown;
      r.mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
