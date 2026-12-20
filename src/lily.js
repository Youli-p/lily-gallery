import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Lily scene: starfield, segmented glass lily with per-part hinges, drifting loose petals.
// `state` is driven from outside (scroll): bloom 0 = bud, 1 = fully open.
// The model is authored fully open, so bloom 1 is its natural pose and the bud folds each petal toward the axis.

// Model-space facts about white_lily.glb (glTF coords: flower faces +Z, base tube at the back).
const ROLES = { 2: 'stamen', 4: 'stamen', 15: 'base', 14: 'inner', 16: 'inner', 17: 'inner' };
const BASE = new THREE.Vector3(-0.02, 0.5, -0.06); // where the petals meet the base tube
const AXIS = new THREE.Vector3(0, 0.1, 1).normalize(); // direction the flower faces
const BUD_LEAN = { outer: 0.22, inner: 0.12 }; // radians from the axis when closed
const FOLD_SIGN = -1; // flips which way "closing" rotates
const FOLD_EXTRA = {}; // per-part fold tweaks in radians, e.g. { 0: 0.3 }, for tuning by eye

export function createLilyScene(canvas, { debug = false, reduce = false, mobile = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040408);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xdcd8ff, 0x15122a, 1.1));
  const key = new THREE.DirectionalLight(0xfff4f8, 1.6); key.position.set(2, 5, 4); scene.add(key);
  const back = new THREE.DirectionalLight(0x9fb2ff, 1.4); back.position.set(-3, 2, -4); scene.add(back);

  // starfield
  {
    const n = mobile ? 700 : 1400, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = 25 + Math.random() * 50, a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
      p.set([r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.75, depthWrite: false })));
  }

  const glass = (inner) => new THREE.MeshPhysicalMaterial({
    color: inner ? 0xf6e9f6 : 0xe4e0ff, transparent: true, opacity: inner ? 0.62 : 0.34,
    side: THREE.DoubleSide, depthWrite: false, roughness: 0.06, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 1, envMapIntensity: 1.6, ior: 1.5,
    emissive: new THREE.Color(inner ? 0x3b2a44 : 0x1d1b38), emissiveIntensity: 0.8,
  });

  // flower: outer group positioned in the scene; `model` holds model-space pivots, scaled to ~3.4 units
  const flower = new THREE.Group(); scene.add(flower);
  const model = new THREE.Group(); flower.add(model);
  const parts = [];
  const state = { bloom: 0, camR: 9, camY: 1.2, orbit: 0, lookY: 0.6, lookX: 0 };
  const api = { scene, cam, renderer, flower, model, parts, state, ready: null, debugOverride: null };

  api.ready = new GLTFLoader().loadAsync('/models/white_lily.glb').then((gltf) => {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const meshes = [];
    root.traverse((o) => { if (o.isMesh) meshes.push(o); });

    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const k = 3.4 / Math.max(size.x, size.y, size.z);
    model.scale.setScalar(k);
    model.position.copy(center).multiplyScalar(-k);

    const v = new THREE.Vector3();
    meshes.forEach((m) => {
      const i = +m.name.replace(/\D+/g, '');
      const role = ROLES[i] || 'outer';
      const geo = m.geometry;
      geo.computeBoundingBox();
      const c = geo.boundingBox.getCenter(new THREE.Vector3());

      // hinge point: the vertex nearest the flower base (where the petal attaches)
      const pos = geo.attributes.position;
      const hinge = new THREE.Vector3();
      let best = Infinity;
      for (let j = 0; j < pos.count; j++) {
        v.fromBufferAttribute(pos, j);
        const d = v.distanceToSquared(BASE);
        if (d < best) { best = d; hinge.copy(v); }
      }

      // radial direction (from the axis out to the petal), hinge axis perpendicular to it
      const radial = c.clone().sub(BASE);
      radial.addScaledVector(AXIS, -radial.dot(AXIS));
      const dist = radial.length();
      radial.normalize();
      const hingeAxis = new THREE.Vector3().crossVectors(AXIS, radial).normalize();

      // fold needed to bring the petal from its open lean to the bud lean.
      // Lean mixes the petal's middle and its tip (farthest vertex), so curled-back tips fold far enough.
      let tip = hinge, far = 0;
      for (let j = 0; j < pos.count; j++) {
        v.fromBufferAttribute(pos, j);
        const d = v.distanceToSquared(hinge);
        if (d > far) { far = d; tip = v.clone(); }
      }
      const lean = (c.clone().sub(hinge).normalize().angleTo(AXIS) + tip.clone().sub(hinge).normalize().angleTo(AXIS)) / 2
        + (FOLD_EXTRA[i] || 0);
      const fold = role === 'outer' || role === 'inner' ? Math.max(0, lean - BUD_LEAN[role]) : 0;

      // pivot group sits at the hinge point; the mesh is offset so it stays where it was
      const pivot = new THREE.Group();
      pivot.name = 'pivot_' + m.name;
      pivot.position.copy(hinge);
      model.add(pivot);
      pivot.add(m);
      m.position.copy(hinge).negate();

      const glassMat = glass(role !== 'outer');
      m.material = glassMat;
      m.renderOrder = role === 'outer' ? 2 : 1;
      parts.push({ i, name: m.name, role, mesh: m, pivot, center: c, hinge, hingeAxis, fold, dist, lean,
        verts: pos.count, glassMat, jitter: Math.random() });
    });
    parts.sort((a, b) => a.i - b.i);
    return api;
  });

  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  // bloom: outer petals open over 0–0.65, inner over 0.35–1; stamens rise with the inner ones
  api.update = (t) => {
    const b = state.bloom;
    for (const p of parts) {
      if (p.role === 'outer' || p.role === 'inner') {
        const prog = p.role === 'outer' ? ease(b / 0.65) : ease((b - 0.35) / 0.65);
        const sway = reduce ? 0 : Math.sin(t * 0.8 + p.jitter * 9) * 0.015 * prog;
        p.pivot.quaternion.setFromAxisAngle(p.hingeAxis, FOLD_SIGN * ((1 - prog) * p.fold) + sway);
      } else if (p.role === 'stamen') {
        p.pivot.scale.setScalar(0.6 + 0.4 * ease((b - 0.3) / 0.7));
      }
    }
  };

  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
  });

  api.glass = glass;
  return api;
}
