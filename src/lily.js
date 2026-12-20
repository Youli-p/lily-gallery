import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Lily scene: starfield and the glass-and-silver lily.
// `state.bloom` is driven from outside (scroll): 0 = closed bud, 1 = fully open. The page starts open and closes as you scroll.
// lily_bud.glb carries a 'bud' shape (morph target) on every part, made in Blender (blender/make_bud.py):
// the open flower is the base shape, and the bud is a teardrop with the glass petals as the outer shell.
// Opening blends each part from its bud shape back to the open one.

const MODEL_URL = '/models/lily_bud.glb';
// Bloom timing per group, as [start, end] within bloom 0–1: the glass shell opens first, then the silver core unfurls.
const TIMING = { glass: [0, 0.6], silver: [0.3, 1] };

// Outer petals: white glass. opacity = face-on density; rimAlpha = how solid edges get; ripple = blown-glass surface.
const GLASS = { color: 0xffffff, opacity: 0.55, emissive: 0x15151a, rim: 0xffffff, rimAlpha: 0.9, ripple: 0.22 };
// Everything else (inner petals, stamens, base): polished silver.
const SILVER = { color: 0xd9dbe2, roughness: 0.16, envMapIntensity: 1.6 };

// Soft, tileable ripple normal map (sum of sines), like the uneven surface of hand-blown glass.
function makeRippleNormalMap(size = 256) {
  const h = new Float32Array(size * size);
  const T = Math.PI * 2 / size;
  const waves = [[3, 1, 1], [1, 4, 0.8], [5, 3, 0.5], [2, 7, 0.35], [9, 4, 0.25], [6, 11, 0.15]];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0;
    for (const [a, b, w] of waves) v += w * Math.sin(T * (a * x + b * y) + a * 1.7) * Math.cos(T * (b * x - a * y) + b);
    h[y * size + x] = v;
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (i, j) => h[((j + size) % size) * size + ((i + size) % size)];
    const dx = at(x + 1, y) - at(x - 1, y), dy = at(x, y + 1) - at(x, y - 1);
    const n = new THREE.Vector3(-dx * 4, -dy * 4, 1).normalize();
    const o = (y * size + x) * 4;
    data[o] = (n.x * 0.5 + 0.5) * 255; data[o + 1] = (n.y * 0.5 + 0.5) * 255; data[o + 2] = (n.z * 0.5 + 0.5) * 255; data[o + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// A long lily petal: pointed at both ends, cupped across its width and curving back along its length.
function makePetalGeometry() {
  const geo = new THREE.PlaneGeometry(1, 1, 10, 28);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, t = p.getY(i) + 0.5; // u across 0..1, t along 0..1
    const width = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9) * 0.42;
    const x = (u - 0.5) * 2 * width;
    const y = t * 1.8 - 0.9;
    const z = -Math.pow((u - 0.5) * 2, 2) * width * 0.35 + Math.pow(t, 2.2) * 0.45; // cup + recurve toward the tip
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createLilyScene(canvas, { debug = false, reduce = false, mobile = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  // Background: near-black with a soft coloured glow behind the flower. Its colour and strength change per
  // chapter of the page (api.setMood, driven from scroll.js). Drawn into a small canvas; three stretches it
  // over the whole screen.
  const moodCanvas = document.createElement('canvas');
  moodCanvas.width = moodCanvas.height = 256;
  const moodCtx = moodCanvas.getContext('2d');
  const moodTex = new THREE.CanvasTexture(moodCanvas);
  moodTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = moodTex;
  let moodKey = '';
  // r, g, b: 0-255 glow colour; cx, cy: glow centre as a fraction of the screen; amount: 0-1 strength
  const setMood = (r, g, b, cx = 0.5, cy = 0.45, amount = 1) => {
    r = Math.round(r); g = Math.round(g); b = Math.round(b);
    const key = `${r},${g},${b}|${cx.toFixed(3)}|${cy.toFixed(3)}|${amount.toFixed(3)}`;
    if (key === moodKey) return;
    moodKey = key;
    const c = moodCtx;
    c.globalAlpha = 1;
    c.fillStyle = '#040408';
    c.fillRect(0, 0, 256, 256);
    const grad = c.createRadialGradient(cx * 256, cy * 256, 0, cx * 256, cy * 256, 210);
    grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
    grad.addColorStop(0.4, `rgba(${r},${g},${b},0.4)`); // fades out softly
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    c.globalAlpha = Math.max(0, Math.min(1, amount));
    c.fillStyle = grad;
    c.fillRect(0, 0, 256, 256);
    moodTex.needsUpdate = true;
  };
  setMood(21, 20, 42);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xdcd8ff, 0x15122a, 0.55));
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

  const ripple = makeRippleNormalMap();
  const glass = (over = {}) => {
    const s = { ...GLASS, ...over };
    const m = new THREE.MeshPhysicalMaterial({
      color: s.color, transparent: true, opacity: s.opacity,
      side: THREE.DoubleSide, depthWrite: false, roughness: 0.08, metalness: 0,
      clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1,
      envMapIntensity: 2.4, ior: 1.5,
      emissive: new THREE.Color(s.emissive), emissiveIntensity: 0.6,
      normalMap: ripple, normalScale: new THREE.Vector2(s.ripple, s.ripple),
      clearcoatNormalMap: ripple, clearcoatNormalScale: new THREE.Vector2(s.ripple * 0.6, s.ripple * 0.6),
    });
    // Fresnel: glass looks clearer face-on and denser, brighter at glancing angles (petal edges and curls)
    m.onBeforeCompile = (shader) => {
      shader.uniforms.rimColor = { value: new THREE.Color(s.rim) };
      shader.uniforms.rimAlpha = { value: s.rimAlpha };
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform vec3 rimColor;\nuniform float rimAlpha;\nvoid main() {')
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
          float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
          gl_FragColor.a = mix(gl_FragColor.a, 1.0, fres * rimAlpha);
          gl_FragColor.rgb += rimColor * fres * 0.3;`);
    };
    return m;
  };
  const silver = () => new THREE.MeshPhysicalMaterial({
    color: SILVER.color, metalness: 1, roughness: SILVER.roughness, envMapIntensity: SILVER.envMapIntensity,
    side: THREE.DoubleSide, clearcoat: 0.5, clearcoatRoughness: 0.1,
  });

  // flower: outer group positioned in the scene; `model` holds the lily, scaled to ~3.4 units
  const flower = new THREE.Group(); scene.add(flower);
  const model = new THREE.Group(); flower.add(model);
  const parts = [];
  // orbit: camera angle around the flower (0 = facing it, ~1.57 = side on); sx/sy: where the flower sits on screen,
  // as a fraction of the viewport from the centre (+x right, +y down), so it can be moved clear of the text.
  // tilt: how far the flower's face is turned up toward the viewer (radians).
  const state = { bloom: 1, camR: 9, camY: 1.2, orbit: 0, lookY: 0, lookX: 0, sx: 0, sy: 0, tilt: 0 };
  const api = { scene, cam, renderer, flower, model, parts, state, ready: null, setMood };

  const PART_NAME = /^(glass_petal_\d+|silver_petal_\d+|inner_cup|stamens|base)/;
  const partName = (o) => { for (let x = o; x; x = x.parent) { const m = x.name.match(PART_NAME); if (m) return m[1]; } return o.name; };

  api.ready = new GLTFLoader().loadAsync(MODEL_URL).then((gltf) => {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const k = 3.4 / Math.max(size.x, size.y, size.z);
    model.scale.setScalar(k);
    model.position.copy(center).multiplyScalar(-k);
    model.add(root);

    const glassMat = glass(), silverMat = silver();
    root.traverse((m) => {
      if (!m.isMesh) return;
      const name = partName(m);
      const group = name.startsWith('glass') ? 'glass' : 'silver';
      m.material = group === 'glass' ? glassMat : silverMat;
      m.renderOrder = group === 'glass' ? 2 : 0;
      const budIndex = m.morphTargetDictionary?.bud ?? 0;
      m.geometry.computeBoundingBox();
      parts.push({ name, group, mesh: m, pivot: m, budIndex, center: m.geometry.boundingBox.getCenter(new THREE.Vector3()),
        verts: m.geometry.attributes.position.count, glassMat: m.material });
    });
    parts.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    api.update(0);
    return api;
  });

  // Background: abstract glass petals drifting slowly at different depths, behind the flower and the text.
  const petals = new THREE.Group();
  scene.add(petals);
  {
    const geo = makePetalGeometry();
    // faint lavender glass, mostly edge glow
    const mat = glass({ color: 0xd9d2ff, opacity: 0.04, rim: 0xe6e0ff, rimAlpha: 0.55, emissive: 0x0d0b1a, ripple: 0 });
    mat.normalMap = mat.clearcoatNormalMap = null; // smooth, no ripple stripes
    mat.envMapIntensity = 0.5;
    mat.clearcoat = 0.25;
    mat.blending = THREE.AdditiveBlending; // only adds light: glowing edges, never a dark shape
    const n = mobile ? 12 : 26;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat);
      const z = -7 - Math.random() * 16;
      const spread = 6 + -z * 0.55; // farther petals spread wider so they still fill the frame
      m.position.set((Math.random() - 0.5) * spread * 2, (Math.random() - 0.5) * spread * 1.3, z);
      m.rotation.set(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3);
      m.scale.setScalar(0.5 + Math.random() * 0.8);
      m.renderOrder = -1;
      m.userData = {
        spread, vx: (Math.random() - 0.3) * 0.12, vy: 0.05 + Math.random() * 0.1,
        spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.35),
        phase: Math.random() * 6.3,
      };
      petals.add(m);
    }
  }
  let last = 0;
  api.updatePetals = (t, scrollProgress = 0) => {
    const dt = Math.min(0.05, t - last); last = t;
    if (!reduce) {
      for (const m of petals.children) {
        const u = m.userData;
        m.position.x += (u.vx + Math.sin(t * 0.3 + u.phase) * 0.05) * dt;
        m.position.y += u.vy * dt;
        m.rotation.x += u.spin.x * dt; m.rotation.y += u.spin.y * dt; m.rotation.z += u.spin.z * dt;
        const lim = u.spread;
        if (m.position.y > lim * 0.7) m.position.y = -lim * 0.7;
        if (m.position.x > lim) m.position.x = -lim; else if (m.position.x < -lim) m.position.x = lim;
      }
    }
    petals.position.y = scrollProgress * 3; // petals rise past as you scroll, for depth
  };
  api.petals = petals;

  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  api.update = () => {
    const b = state.bloom;
    for (const p of parts) {
      if (!p.mesh.morphTargetInfluences) continue;
      const [s0, s1] = TIMING[p.group];
      p.mesh.morphTargetInfluences[p.budIndex] = 1 - ease((b - s0) / (s1 - s0));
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
