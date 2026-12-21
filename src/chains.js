import * as THREE from 'three';

// "Dancing in Chains": two quiet chains cut across opposite corners of the screen (top left, bottom right), hanging
// in a gentle sag and swaying a little, like chains slung from just outside the frame. They're placed in screen
// space every frame, so they stay in their corners however the camera moves, and fade out with the flower.

const CHAIN = {
  // each chain runs between two points given in screen coordinates (-1…1, y up), just outside the frame
  runs: [
    { a: [-1.06, 0.42], b: [-0.5, 1.06], sag: 0.12 },  // across the top-left corner
    { a: [1.06, -0.42], b: [0.5, -1.06], sag: 0.12 },  // across the bottom-right corner
  ],
  depth: 3.2,                                    // distance from the camera
  link: { len: 0.1, width: 0.04, tube: 0.0062 },   // one link: length, width, wire thickness
  sway: { amount: 0.035, speed: 0.35 },          // how far and how fast the chains swing
  opacity: 0.55,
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

export function createChains(lily, { reduce }) {
  const { scene, cam } = lily;
  const L = CHAIN.link, pitch = L.len - L.tube * 3.6;
  const geo = new THREE.TubeGeometry(new LinkPath(L.len, L.width), 64, L.tube, 8, true);
  // dark smoky glass with a faint lilac edge: catches a little light, never competes with the flower
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x0c0a13, roughness: 0.22, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.16,
    specularIntensity: 0.7, envMapIntensity: 0.9, transparent: true, opacity: CHAIN.opacity,
  });
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);
      gl_FragColor.rgb += vec3(0.78, 0.72, 1.0) * fres * 0.22;`);
  };
  const MAX = 90;
  const runs = CHAIN.runs.map((run, i) => {
    const mesh = new THREE.InstancedMesh(geo, mat, MAX);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1;
    scene.add(mesh);
    return { ...run, mesh, phase: i * 2.1 };
  });

  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), P = new THREE.Vector3();
  const T = new THREE.Vector3(), N = new THREE.Vector3(), fwd = new THREE.Vector3(), down = new THREE.Vector3();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), basis = new THREE.Matrix4(), twist = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(1, 0, 0);
  const pts = Array.from({ length: 121 }, () => new THREE.Vector3()), acc = new Float32Array(121);
  // a point on screen (x, y in -1…1), CHAIN.depth in front of the camera
  const onScreen = ([x, y], out) => {
    out.set(x, y, 0.5).unproject(cam).sub(cam.position).normalize();
    return out.multiplyScalar(CHAIN.depth / out.dot(fwd)).add(cam.position);
  };

  return function update(t, show) {
    for (const r of runs) r.mesh.visible = show > 0.01;
    if (show <= 0.01) return;
    mat.opacity = CHAIN.opacity * show;
    cam.updateMatrixWorld();
    cam.getWorldDirection(fwd);
    down.set(0, -1, 0).applyQuaternion(cam.quaternion);
    for (const r of runs) {
      onScreen(r.a, A); onScreen(r.b, B);
      const span = A.distanceTo(B);
      const sw = reduce ? 0 : Math.sin(t * CHAIN.sway.speed + r.phase);
      // the chain hangs from A to B: a curve whose middle drops (and swings a little) under its own weight
      C.addVectors(A, B).multiplyScalar(0.5)
        .addScaledVector(down, span * (r.sag + CHAIN.sway.amount * 0.4 * sw))
        .addScaledVector(fwd, span * CHAIN.sway.amount * sw);
      let len = 0;
      for (let i = 0; i <= 120; i++) {
        const u = i / 120, v = 1 - u;
        pts[i].set(0, 0, 0).addScaledVector(A, v * v).addScaledVector(C, 2 * u * v).addScaledVector(B, u * u);
        if (i) len += pts[i].distanceTo(pts[i - 1]);
        acc[i] = len;
      }
      // links along it, every other one turned a quarter so they interlock
      const n = Math.min(MAX, Math.floor(len / pitch));
      let j = 0;
      for (let k = 0; k < n; k++) {
        const d = (k + 0.5) * pitch;
        while (j < 119 && acc[j + 1] < d) j++;
        const f = (d - acc[j]) / Math.max(1e-6, acc[j + 1] - acc[j]);
        P.lerpVectors(pts[j], pts[j + 1], f);
        T.subVectors(pts[j + 1], pts[j]).normalize();
        N.crossVectors(fwd, T).normalize();
        basis.makeBasis(T, N, new THREE.Vector3().crossVectors(T, N));
        q.setFromRotationMatrix(basis);
        if (k % 2) q.multiply(twist.setFromAxisAngle(X, Math.PI / 2));
        m.compose(P, q, one);
        r.mesh.setMatrixAt(k, m);
      }
      r.mesh.count = n;
      r.mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
