import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Lily scene: starfield and the frosted pearl-glass lily, lit from inside.
// `state.bloom` is driven from outside (scroll): 0 = closed bud, 1 = fully open. The page starts open and closes as you scroll.
// lily_bud.glb carries a 'bud' shape (morph target) on every part, made in Blender (blender/make_bud.py):
// the open flower is the base shape, and the bud is a teardrop with the glass petals as the outer shell.
// Opening blends each part from its bud shape back to the open one.

const MODEL_URL = '/models/lily_bud.glb';
// Opening unfolds layer by layer: each petal has its own short window within bloom 0–1, the outer (glass) petals
// first, one after another, then the inner petals, then the cup and the stamens. Closing plays it in reverse.
// (The names 'glass' / 'silver' come from the model's part names; the core is no longer silver.)
const UNFOLD = { window: 0.42 };       // how much of the bloom each petal takes to open (overlapping its neighbours)

// The flower is one family of material: frosted pearl glass with a light inside it.
// Outer petals (the shell): real frosted glass. Light passes through and blurs what is behind it, so the glowing
// core shows through the closed bud as a soft haze. The faint rainbow sheen at the edges is thin-film iridescence.
const SHELL = {
  color: 0xd8d2ea, roughness: 0.42, transmission: 1, thickness: 0.9, ior: 1.42,
  attenuationColor: 0xd9c6ff, attenuationDistance: 1.6,       // thicker glass turns faintly lilac
  iridescence: 0.55, iridescenceIOR: 1.3, iridescenceThicknessRange: [180, 520],
  sheen: 0.25, sheenColor: 0xf3d6ff, sheenRoughness: 0.45,
  clearcoat: 0.7, clearcoatRoughness: 0.18,                   // a satin skin over the frosted body
  envMapIntensity: 0.6,
};
// Inner petals and base: milky opal. Not see-through; soft pearly sheen, and it glows from within as the bud closes.
// (Kept mid-toned on purpose: a white base colour washes out to flat white under the lights.)
const CORE = {
  color: 0x6f6889, roughness: 0.45, metalness: 0,
  iridescence: 0.7, iridescenceIOR: 1.35, iridescenceThicknessRange: [220, 640],
  sheen: 0.3, sheenColor: 0xe0c8ff, sheenRoughness: 0.5,  // low sheen, so folds shade instead of turning flat white
  clearcoat: 0.45, clearcoatRoughness: 0.3, envMapIntensity: 0.35,
};
// The light inside the flower: a pale rose-lilac, warmer at the heart (stamens).
const GLOW = { core: 0xe9c9ff, heart: 0xffd2e4 };
// Glow when fully open and when fully closed; it blends between them as the flower closes, so the page ends on a
// glowing bud. shell/core/heart: how strongly each part glows; bloom: how far the light spills into the dark.
const GLOW_OPEN = { shell: 0.0, core: 0.0, heart: 0.06, bloom: 0.06 };
const GLOW_BUD = { shell: 0.12, core: 0.06, heart: 0.3, bloom: 0.18 };

// Background petals still use the older hand-tuned glass below.
// Background petals, after Veldara: few, medium-sized, along the left and right edges of the screen.
const PETALS = {
  desktop: 8, phone: 5, late: 2,  // how many; `late` ones fade in after the hero
  depth: [6.5, 9],                // distance from the camera
  band: 0.16,                     // how far in from the edge they may sit (fraction of half the screen width)
  overhang: 0.06,                 // and how far past it (partly cut off)
  size: [0.07, 0.12],             // petal length, as a fraction of the screen height
  parallax: 1.6,                  // screen heights a petal travels up over the whole page's scroll
};
const GLASS = { color: 0xffffff, opacity: 0.55, emissive: 0x15151a, rim: 0xffffff, rimAlpha: 0.9, ripple: 0.22 };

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

// A lily petal (tepal), the way real ones grow: a narrow claw at the base, widest a little below the middle, tapering
// to a long point; a groove down the midrib; softly ruffled edges; the tip curling back, with a slight twist.
// `o` varies the shape so no two kinds of petal look alike.
function makePetalGeometry(o = {}) {
  const { width = 0.36, ruffle = 0.05, recurve = 0.55, twist = 0.35, groove = 0.05, seed = 0 } = o;
  const geo = new THREE.PlaneGeometry(1, 1, 28, 72);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, t = p.getY(i) + 0.5; // u across 0..1, t base → tip 0..1
    const claw = Math.min(1, t / 0.14) ** 0.6;                       // narrow at the base
    const body = Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)) ** 0.75; // widest just below the middle
    const tip = (1 - t) ** 0.35;                                      // a long, fine point
    const w = width * claw * body * tip + 0.004;
    const a = (u - 0.5) * 2;                                          // -1 … 1 across
    let x = a * w;
    const y = t * 1.9 - 0.95;
    let z = -a * a * w * 0.32                                         // cupped across
      - groove * w * Math.exp(-((a / 0.22) ** 2))                     // groove down the midrib
      + ruffle * Math.abs(a) ** 3 * Math.sin(t * 26 + seed + a * 2) * (0.3 + t) // ruffled edges, more toward the tip
      + recurve * t ** 2.6;                                           // curling back toward the tip
    const tw = twist * t * t, c = Math.cos(tw), s2 = Math.sin(tw);    // slight twist along its length
    const xr = x * c - z * s2; z = x * s2 + z * c; x = xr;
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Glowing line-work, used for the lily's leaves and the seed's sprout: light only where a surface turns away from
// you (outlines, folds), and, through the model's normal map, along its veins. Where a leaf faces you it stays clear.
// It fades in between heights fade[0] → fade[1] (model units), and `top` (a uniform the caller can move) cuts
// everything above top.value.x off softly over top.value.y units: raise it to make a plant grow upward.
export function lineDrawn(src, { color, strength, sharp, veins, fade, top = { value: new THREE.Vector2(1e9, 1) } }) {
  const lm = new THREE.MeshStandardMaterial({
    normalMap: src.normalMap, normalScale: new THREE.Vector2(veins, veins),
    side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  lm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      lineColor: { value: new THREE.Color(color) }, lineStrength: { value: strength },
      lineSharp: { value: sharp }, lineFade: { value: new THREE.Vector2(...fade) }, lineTop: top,
    });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vPlantY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlantY = position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying float vPlantY; uniform vec3 lineColor; uniform float lineStrength, lineSharp; uniform vec2 lineFade, lineTop;`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), lineSharp);
        float show = smoothstep(lineFade.x, lineFade.y, vPlantY) * (1.0 - smoothstep(lineTop.x - lineTop.y, lineTop.x, vPlantY));
        gl_FragColor = vec4(lineColor * rim * lineStrength * show, 1.0);`);
  };
  return lm;
}

export function createLilyScene(canvas, { debug = false, reduce = false, mobile = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;
  // frosted glass re-renders what is behind it; at half resolution on phones it looks the same (it's blurred anyway)
  if ('transmissionResolutionScale' in renderer) renderer.transmissionResolutionScale = mobile ? 0.5 : 0.75;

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
  // Soft, colour-matched light (no hard studio highlights): lilac from above, a cool rim from behind, a rose fill.
  scene.add(new THREE.HemisphereLight(0xe6e0ff, 0x1a1430, 0.18));
  const key = new THREE.DirectionalLight(0xfff2fa, 1.05); key.position.set(2, 5, 4); scene.add(key);
  const back = new THREE.DirectionalLight(0xa9b6ff, 1.6); back.position.set(-3, 2, -4); scene.add(back);
  const fill = new THREE.DirectionalLight(0xffc9e6, 0.3); fill.position.set(-4, -1, 3); scene.add(fill);

  // Soft bloom: only the brightest parts (the inner glow) bleed light into the dark around them.
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.addPass(new RenderPass(scene, cam));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), GLOW_OPEN.bloom, 0.6, 0.9);
  if (mobile) bloomPass.resolution.set(innerWidth / 2, innerHeight / 2);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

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
  const col = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, /color/i.test(k) ? new THREE.Color(v) : v]));
  const shell = () => new THREE.MeshPhysicalMaterial({
    ...col(SHELL), side: THREE.DoubleSide,
    emissive: new THREE.Color(GLOW.core), emissiveIntensity: 0,
  });
  const core = (glow) => new THREE.MeshPhysicalMaterial({
    ...col(CORE), side: THREE.DoubleSide,
    emissive: new THREE.Color(glow), emissiveIntensity: 0,
  });
  // "Lit from inside" on the shell: the glow is strongest where you look straight through the glass (the middle
  // of a petal) and fades toward the edges, the way light inside a frosted lamp shows.
  const glowFromInside = (m) => {
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
        totalEmissiveRadiance *= mix(0.25, 1.0, pow(facing, 1.6));`);
    };
    return m;
  };

  // flower: outer group positioned in the scene; `model` holds the lily, scaled to ~3.4 units
  const flower = new THREE.Group(); scene.add(flower);
  const model = new THREE.Group(); flower.add(model);
  const parts = [];
  // orbit: camera angle around the flower (0 = facing it, ~1.57 = side on); sx/sy: where the flower sits on screen,
  // as a fraction of the viewport from the centre (+x right, +y down), so it can be moved clear of the text.
  // tilt: how far the flower's face is turned up toward the viewer (radians).
  const state = { bloom: 1, camR: 9, camY: 1.2, orbit: 0, lookY: 0, lookX: 0, sx: 0, sy: 0, tilt: 0 };
  const api = { scene, cam, renderer, composer, flower, model, parts, state, ready: null, setMood };
  const mats = { shell: null, core: null, heart: null };
  api.render = () => composer.render();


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

    mats.shell = glowFromInside(shell());
    mats.core = core(GLOW.core);
    mats.heart = core(GLOW.heart);
    root.traverse((m) => {
      if (!m.isMesh) return;
      const name = partName(m);
      const group = name.startsWith('glass') ? 'glass' : 'silver';
      m.material = group === 'glass' ? mats.shell : name === 'stamens' ? mats.heart : mats.core;
      m.renderOrder = group === 'glass' ? 2 : 0;
      const budIndex = m.morphTargetDictionary?.bud ?? 0;
      m.geometry.computeBoundingBox();
      parts.push({ name, group, mesh: m, pivot: m, budIndex, center: m.geometry.boundingBox.getCenter(new THREE.Vector3()),
        verts: m.geometry.attributes.position.count, glassMat: m.material });
    });
    parts.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    // the order petals unfold in: outer petals, inner petals, then cup, stamens (the base moves with the first)
    const rank = (n) => (n.startsWith('glass') ? 0 : n.startsWith('silver') ? 1 : n === 'inner_cup' ? 2 : n === 'stamens' ? 3 : -1);
    const names = [...new Set(parts.map((p) => p.name))].filter((n) => rank(n) >= 0)
      .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, undefined, { numeric: true }));
    const span = 1 - UNFOLD.window;
    for (const p of parts) {
      const i = names.indexOf(p.name);
      p.start = i < 0 ? 0 : (i / Math.max(1, names.length - 1)) * span;
    }
    stem = makeStem();
    api.update(0);
    return api;
  });

  // Background: abstract glass petals drifting slowly at different depths, behind the flower and the text.
  const petals = new THREE.Group();
  scene.add(petals);
  {
    // a few kinds of petal: broad, slender, ruffled, strongly curled
    const kinds = [
      makePetalGeometry({ width: 0.4, ruffle: 0.012, recurve: 0.45, twist: 0.25, seed: 0 }),
      makePetalGeometry({ width: 0.32, ruffle: 0.008, recurve: 0.6, twist: -0.3, seed: 1.7 }),
      makePetalGeometry({ width: 0.36, ruffle: 0.015, recurve: 0.35, twist: 0.4, seed: 3.1 }),
      makePetalGeometry({ width: 0.34, ruffle: 0.01, recurve: 0.7, twist: -0.15, seed: 4.4 }),
    ];
    // A petal's skin: translucent, brighter at the edges, fine veins fanning from the base to the tip.
    const skin = (() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 256;
      const g = c.getContext('2d');
      const img = g.createImageData(128, 256);
      for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) {
        const a = Math.abs(x / 63.5 - 1), t = 1 - y / 255;        // across 0 (middle) … 1 (edge); along base 0 … tip 1
        const v = 0.16 + 0.55 * a ** 5 + 0.12 * (1 - t) ** 2;      // edges and base glow most
        const o = (y * 128 + x) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.min(255, v * 255);
      }
      g.putImageData(img, 0, 0);
      g.lineCap = 'round';
      for (let k = -7; k <= 7; k++) {                              // veins
        g.strokeStyle = `rgba(255,255,255,${k === 0 ? 0.35 : 0.12})`;
        g.lineWidth = k === 0 ? 1.6 : 0.9;
        g.beginPath(); g.moveTo(64, 256);
        g.quadraticCurveTo(64 + k * 5, 150, 64 + k * 8.5, 10);
        g.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    })();
    const tint = [0xdcd8ff, 0xcfdcff, 0xe8d6ff];
    // After Veldara: a handful of medium petals, all near the edges of the screen (some partly cut off by it),
    // never in the middle where the flower and the text are, and none so small or far that they read as specks.
    // They travel with the camera, so the layout holds while it swings round the flower. A couple more fade in once
    // you scroll past the hero (`late`).
    const rand = (() => { let x = 7; return () => ((x = (x * 16807) % 2147483647) / 2147483647); })(); // the same layout every visit
    const halfH = (d) => d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)); // half the screen height at distance d
    const n = mobile ? PETALS.phone : PETALS.desktop;
    for (let i = 0; i < n + PETALS.late; i++) {
      const late = i >= n;
      const d = PETALS.depth[0] + rand() * (PETALS.depth[1] - PETALS.depth[0]);
      const hy = halfH(d), hx = hy * cam.aspect;
      // alternate left and right edges, spread down the height; x is 0 at the very edge, 1 at the band's inner side
      const side = i % 2 ? 1 : -1;
      const x = side * hx * (1 + PETALS.overhang - rand() * (PETALS.band + PETALS.overhang));
      const y = ((Math.floor(i / 2) + 0.15 + rand() * 0.7) / Math.ceil((n + PETALS.late) / 2) - 0.5) * 2 * hy;
      const mat = new THREE.MeshBasicMaterial({
        map: skin, color: tint[i % tint.length], transparent: true, side: THREE.DoubleSide,
        opacity: 0.32 + rand() * 0.18, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const m = new THREE.Mesh(kinds[i % kinds.length], mat);
      m.position.set(x, y, -d);
      m.rotation.set(rand() * 6.3, rand() * 6.3, rand() * 6.3);
      const size = hy * 2 * (PETALS.size[0] + rand() * (PETALS.size[1] - PETALS.size[0]));
      m.scale.set(size * (0.85 + rand() * 0.3), size, size);
      m.renderOrder = -1;
      m.userData = {
        hy, y0: y, x0: x, late, opacity: mat.opacity,
        parallax: hy * 2 * PETALS.parallax,                         // how far it moves over the whole page's scroll
        vy: -(0.02 + rand() * 0.04),                                 // drifting slowly down, like falling petals
        spin: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.2),
        phase: rand() * 6.3,
      };
      petals.add(m);
    }
  }
  let last = 0, lastScroll = 0, flutter = 0;
  // pastHero: 0 on the opening screen → 1 once scrolled a screen down (brings in the second set of petals)
  api.updatePetals = (t, scrollProgress = 0, pastHero = 1) => {
    petals.position.copy(cam.position);
    petals.quaternion.copy(cam.quaternion);
    const dt = Math.min(0.05, t - last); last = t;
    if (stem && !reduce) stem.leaves.rotation.set(Math.sin(t * 0.5) * LEAVES.sway, 0, Math.sin(t * 0.37 + 1) * LEAVES.sway);
    // scrolling stirs the air: petals tumble a little faster for a moment, then settle
    flutter = flutter * Math.exp(-dt * 2) + Math.abs(scrollProgress - lastScroll) * 300;
    lastScroll = scrollProgress;
    for (const m of petals.children) {
      const u = m.userData;
      if (!reduce) {
        const k = 1 + Math.min(4, flutter);
        u.y0 += u.vy * dt;                                           // the slow fall
        m.position.x = u.x0 + Math.sin(t * 0.25 + u.phase) * u.hy * 0.04;   // and a gentle sway, staying at its edge
        m.rotation.x += u.spin.x * dt * k; m.rotation.y += u.spin.y * dt * k; m.rotation.z += u.spin.z * dt * k;
      }
      // scrolling carries them up the screen; off the top, they come back in from below
      const H = u.hy * 2.4, y = u.y0 + scrollProgress * u.parallax + H / 2;
      m.position.y = ((y % H) + H) % H - H / 2;
      if (u.late) { m.material.opacity = u.opacity * pastHero; m.visible = pastHero > 0.01; }
    }
  };
  api.petals = petals;

  // The stem. The model's own is a short blunt stub; it's hidden, and a real one grows from the same spot instead:
  // a swollen receptacle that the petals sit in, narrowing into a short neck (not drawn: only its frame is used),
  // with the leafy stem below.
  // It follows the flower as it opens and closes: each frame it's placed at the stub's (morphed) centre, pointing
  // away from the heart of the flower.
  let stem = null;
  const STEM = { length: 0.5, bend: 0.04, sink: 0.06 }; // the neck, in the model's own units (the flower is ~2 across)
  // The leafy stem below it: the stem and three leaves cut from a whole-lily model (public/models/lily_leaves.glb,
  // made by blender/extract_leaves.mjs), drawn as glowing line-work. Its file is 0–49 units tall, stem top at `top`.
  const LEAVES = {
    url: '/models/lily_leaves.glb', top: [-3.38, 49, 0.07],
    scale: 0.017, turn: 0.5,                   // size (file units → the flower model's), and its turn about the stem
    lift: 0.1, fade: [0, 16],                  // where it starts under the flower; fades out between these heights (file units)
    sway: 0.025,
    line: { color: 0xd4ccff, strength: 0.95, sharp: 2.8, veins: 2.2 }, // colour, brightness, thinness, how strongly veins show
  };
  const stemRadius = (t) => {
    const bulb = 0.028 * Math.exp(-(((t - 0.04) / 0.05) ** 2));    // the receptacle
    return 0.026 - 0.008 * t + bulb + 0.012 * Math.exp(-t / 0.02); // the neck, narrowing to the leafy stem it meets
  };
  const morphed = (mesh, idx, stride = 1) => { // the part's vertices as currently shown, in `model` space
    const g = mesh.geometry, pos = g.attributes.position, mp = g.morphAttributes.position?.[idx];
    const w = mesh.morphTargetInfluences?.[idx] ?? 0, rel = g.morphTargetsRelative;
    const out = new THREE.Vector3(), v = new THREE.Vector3(); let n = 0;
    for (let i = 0; i < pos.count; i += stride) {
      v.fromBufferAttribute(pos, i);
      if (mp) { const x = mp.getX(i), y = mp.getY(i), z = mp.getZ(i);
        if (rel) v.add(new THREE.Vector3(x, y, z).multiplyScalar(w)); else v.lerp(new THREE.Vector3(x, y, z), w); }
      out.add(v.applyMatrix4(mesh.userData.toModel)); n++;
    }
    return out.divideScalar(n);
  };
  function makeStem() {
    const base = parts.filter((p) => p.name === 'base'), heart = parts.filter((p) => p.name === 'inner_cup' || p.name === 'stamens');
    if (!base.length || !heart.length) return null;
    model.updateMatrixWorld(true);
    const inv = model.matrixWorld.clone().invert();
    for (const p of [...base, ...heart]) p.mesh.userData.toModel = inv.clone().multiply(p.mesh.matrixWorld);
    for (const p of base) p.mesh.visible = false;
    // geometry: a tube along -Y with a gentle bend, its radius following stemRadius()
    const pts = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(STEM.bend * t * t, -STEM.length * t, 0)); }
    const curve = new THREE.CatmullRomCurve3(pts);
    const TS = 120, RS = 20, geo = new THREE.TubeGeometry(curve, TS, 1, RS, false);
    const pos = geo.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i <= TS; i++) {
      const t = i / TS; curve.getPointAt(t, c);
      for (let j = 0; j <= RS; j++) {
        const k = i * (RS + 1) + j;
        v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(stemRadius(t)).add(c);
        pos.setXYZ(k, v.x, v.y, v.z);
      }
    }
    geo.translate(0, STEM.sink, 0); // start a little inside the flower so there's no seam
    geo.computeVertexNormals();
    const fc = document.createElement('canvas'); fc.width = 256; fc.height = 1; // the neck fades into the outlined stem
    const fg = fc.getContext('2d'), gr = fg.createLinearGradient(0, 0, 256, 0);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, '#fff'); gr.addColorStop(1, '#000');
    fg.fillStyle = gr; fg.fillRect(0, 0, 256, 1);
    const mat = core(GLOW.core);
    mat.side = THREE.FrontSide; mat.color.multiplyScalar(0.7);
    mat.transparent = true; mat.alphaMap = new THREE.CanvasTexture(fc);
    const mesh = new THREE.Mesh(geo, mat);
    model.add(mesh);
    // the leafy stem hangs from the neck's end, upright in the neck's frame, and fades out toward its foot
    // the solid neck itself isn't drawn (only its frame is used, to follow the flower); the outlined stem starts
    // right at the flower's base
    mat.visible = false;
    const end = new THREE.Vector3(0, LEAVES.lift, 0);
    const leaves = new THREE.Group();
    leaves.position.copy(end);
    mesh.add(leaves);
    // Drawn as glowing line-work (see lineDrawn at the top of this file). Fades out toward the foot.
    new GLTFLoader().loadAsync(LEAVES.url).then((g) => {
      const plant = g.scene;
      plant.traverse((m) => {
        if (!m.isMesh) return;
        m.material = lineDrawn(m.material, { color: LEAVES.line.color, strength: LEAVES.line.strength,
          sharp: LEAVES.line.sharp, veins: LEAVES.line.veins, fade: LEAVES.fade });
        m.renderOrder = 3;
      });
      plant.scale.setScalar(LEAVES.scale);
      plant.position.set(...LEAVES.top).multiplyScalar(-LEAVES.scale); // its stem top sits at the flower's base
      const turn = new THREE.Group(); turn.rotation.y = LEAVES.turn;
      turn.add(plant); leaves.add(turn);
    });
    return { mesh, mat, leaves, base, heart };
  }
  const DOWN = new THREE.Vector3(0, -1, 0);
  function placeStem() {
    if (!stem) return;
    const b = new THREE.Vector3(), h = new THREE.Vector3();
    for (const p of stem.base) b.add(morphed(p.mesh, p.budIndex));
    b.divideScalar(stem.base.length);
    for (const p of stem.heart) h.add(morphed(p.mesh, p.budIndex, 7));
    h.divideScalar(stem.heart.length);
    const dir = b.clone().sub(h).normalize();
    stem.mesh.position.copy(b);
    stem.mesh.quaternion.setFromUnitVectors(DOWN, dir);
    stem.mat.emissiveIntensity = mats.core.emissiveIntensity;
  }

  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const unfurl = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10)); // slow start, slow finish
  api.update = () => {
    const b = state.bloom;
    for (const p of parts) {
      if (!p.mesh.morphTargetInfluences) continue;
      const f = (b - p.start) / UNFOLD.window;
      p.mesh.morphTargetInfluences[p.budIndex] = 1 - unfurl(f);
    }
    // inner glow: faint when open, full in the closed bud
    const g = ease(1 - b), mix = (k) => GLOW_OPEN[k] + (GLOW_BUD[k] - GLOW_OPEN[k]) * g;
    if (mats.shell) {
      mats.shell.emissiveIntensity = mix('shell');
      mats.core.emissiveIntensity = mix('core');
      mats.heart.emissiveIntensity = mix('heart');
    }
    bloomPass.strength = mix('bloom');
    placeStem();
  };

  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
  });

  api.glass = glass;
  api.look = { bloomPass, mats };
  if (import.meta.env.DEV) window.__lily = api; // for tuning in the browser console during development
  return api;
}
