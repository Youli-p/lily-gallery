import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeStamens } from './stamens.js';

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

// "Reimagine": the flower can be remade in other materials (the button bottom right steps through them). Each look
// is the outer petals and pistil (shell), the inner petals (core), the light inside (glow), extra glow on top of
// the usual (lift), its filaments and style (thread) and anthers (pollen), the colour of the line-drawn leaves, seed and sprout (line), and of the seam of light that
// sweeps up the flower as it changes (seam). Frost, the first, is the flower as designed.
const LOOKS = [
  // light: the colour of the seed scene's light and background glow (lilac-blue, gold, wine, rose, pearl-aqua)
  { name: 'Frost', shell: SHELL, core: CORE, glow: GLOW, thread: 0xa89dc4, pollen: 0x5e3a62, line: 0xd4ccff, seam: 0xf0dcff, light: 0x9a8cff, drift: [0xb79cff, 0x9fd0ff], film: true },
  { name: 'Noir',         // a black lily: smoked, nearly black glass, quiet from afar; up close a fine silver sheen
                            // along the edges, deep wine-red where the glass is thickest, and a dim red ember at the heart
    shell: { ...SHELL, color: 0x1a1317, roughness: 0.5, transmission: 0.1, thickness: 1.6, attenuationColor: 0x420812, attenuationDistance: 0.3,
      iridescence: 0.2, iridescenceIOR: 1.6, iridescenceThicknessRange: [260, 420], sheen: 0.45, sheenColor: 0xa9a4b0, sheenRoughness: 0.2,
      clearcoat: 0.35, clearcoatRoughness: 0.25, envMapIntensity: 0.28 },
    core: { ...CORE, color: 0x120a0d, roughness: 0.5, metalness: 0.1, iridescence: 0.08, sheen: 0.55, sheenColor: 0x6a1828, sheenRoughness: 0.5,
      clearcoat: 0.3, clearcoatRoughness: 0.3, envMapIntensity: 0.2 },
    glow: { core: 0x6e1626, heart: 0xa8303f }, lift: { heart: 0.04 }, thread: 0x5a4c55, pollen: 0x3a0f18,
    line: 0xa39ca8, seam: 0xe8dfe6, light: 0xa83a52, drift: [0xd0405c, 0xb9bfe0] },
  { name: 'Gilding',      // the frosted glass, with a hint of gold: warm highlights and a golden shimmer at the edges
    shell: { ...SHELL, color: 0x958b8a, attenuationColor: 0xd9bb84, specularColor: 0xffd890, specularIntensity: 0.75, envMapIntensity: 0.36,
      iridescence: 0.45, iridescenceIOR: 1.5, iridescenceThicknessRange: [380, 560], sheen: 0.3, sheenColor: 0xe8bf72, sheenRoughness: 0.35 },
    // the inner petals kept dim (less reflection, sheen and coat), so each petal and its folds read clearly
    core: { ...CORE, color: 0x544a5a, metalness: 0.25, specularColor: 0xffd27a, specularIntensity: 0.45, envMapIntensity: 0.16,
      clearcoat: 0.25, iridescence: 0.4, iridescenceThicknessRange: [400, 600], sheen: 0.18, sheenColor: 0xffcf7a },
    glow: { core: 0xffe3b8, heart: 0xffd68a }, lift: { heart: 0.04 }, thread: 0xb8a68c, pollen: 0x74511f,
    line: 0xeedcb4, seam: 0xffdf9a, light: 0xf0c070, drift: [0xffb950, 0xffe6d0] },
  { name: 'Opal',         // milky opal: an ethereal play of colour drifting between soft white, pearl, pastel blue
                            // and a subtle green, brighter toward the petal edges and shifting slowly (the opal wash)
    shell: { ...SHELL, color: 0xa9aeb6, roughness: 0.32, transmission: 0.5, attenuationColor: 0xe2f1f0, attenuationDistance: 2.2,
      iridescence: 0.8, iridescenceIOR: 1.8, iridescenceThicknessRange: [260, 480], sheen: 0.25, sheenColor: 0xd8efef, sheenRoughness: 0.4,
      clearcoat: 1, clearcoatRoughness: 0.12 },
    core: { ...CORE, color: 0x727a86, roughness: 0.38, iridescence: 0.8, iridescenceIOR: 1.8, iridescenceThicknessRange: [280, 520],
      sheen: 0.3, sheenColor: 0xe6f3f7 },
    glow: { core: 0xeaf4fb, heart: 0xf4fbf4 }, lift: { heart: 0.04 }, opal: { shell: 0.4, core: 0.28 }, thread: 0xb4c2c6, pollen: 0x8fb8ae,
    line: 0xdcecee, seam: 0xf2fbff, light: 0xa8e0f0, drift: [0x9cc8ff, 0xa8f0d0], film: true },
  { name: 'Rose Quartz',  // milky pink stone with a satin finish, glowing softly
    shell: { ...SHELL, color: 0xb88a9c, roughness: 0.55, thickness: 1.4, attenuationColor: 0xe6a2b9, attenuationDistance: 1.1, envMapIntensity: 0.42,
      iridescence: 0.15, sheen: 0.4, sheenColor: 0xf0c0d2, clearcoat: 0.5, clearcoatRoughness: 0.3 }, // dimmer, so each petal reads
    core: { ...CORE, color: 0x6e4254, envMapIntensity: 0.2, clearcoat: 0.3, iridescence: 0.2, sheen: 0.22, sheenColor: 0xf0b8cc }, // dim inner petals, as Gilding's
    glow: { core: 0xff9fc4, heart: 0xffb3cd }, lift: { heart: 0.06 }, thread: 0xc79aab, pollen: 0x74304a,
    line: 0xffbfd6, seam: 0xffc9dc, light: 0xff8fbf, drift: [0xff8fb8, 0xffc4a8] },
];
// The light drift: the flower stands still while the light round it slowly moves, so highlights slide over the petals and
// their colour breathes between the look's own two tints (`drift` in LOOKS). It only sways back and forth, never circles
// through other colours. seconds: one sway; turn: how far the reflections swing (radians); key/back/fill: how much of the
// tint each light takes; film: how far the shimmer's colours shift (Frost and Opal). Set `on` to false for still light.
const DRIFT = { on: true, seconds: 36, turn: 1.1, key: 0.5, back: 0.75, fill: 0.85, film: 0.16 };
const SWEEP = { duration: 1.6, band: 0.09, glow: 2.2 }; // seconds; seam width (world units) and brightness
// Glow when fully open and when fully closed; it blends between them as the flower closes, so the page ends on a
// glowing bud. shell/core/heart: how strongly each part glows; bloom: how far the light spills into the dark.
const GLOW_OPEN = { shell: 0.0, core: 0.0, heart: 0.06, bloom: 0.06 };
const GLOW_BUD = { shell: 0.12, core: 0.06, heart: 0.3, bloom: 0.18 };

// Background petals still use the older hand-tuned glass below.
// Background petals, after Veldara: few, medium-sized, along the left and right edges of the screen.
const PETALS = {
  inset: 0.13, // computers: how much closer to the middle they all sit (share of half the screen's width)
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
// `strength` and `color` may be a value or a uniform ({ value }) the caller changes, e.g. to fade it in.
// The models are meshopt-compressed (gltf-transform meshopt): this loads one, once, however many places ask for it.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const loaded = new Map();
export function loadModel(url) {
  if (!loaded.has(url)) loaded.set(url, loader.loadAsync(url));
  return loaded.get(url);
}

export function lineDrawn(src, { color, strength, sharp, veins, fade, top = { value: new THREE.Vector2(1e9, 1) } }) {
  const lm = new THREE.MeshStandardMaterial({
    normalMap: src.normalMap, normalScale: new THREE.Vector2(veins, veins),
    side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  lm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      lineColor: color?.value ? color : { value: new THREE.Color(color) }, lineStrength: typeof strength === 'object' ? strength : { value: strength },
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

export function createLilyScene(canvas, { reduce = false, mobile = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  // How sharp to draw, from best to cheapest. On computers with a retina (2×) screen it draws at the screen's full
  // sharpness. What made that slow before was multisampling (smoothing edges by drawing each pixel 4 times): at 2× it
  // fell to 29 frames a second, without it it holds 60 (measured at 1440×900), and at 2× the pixels are small enough
  // that edges look smooth anyway. If a computer can't keep up, it steps down gently: 1.75×, 1.5×, then 1.25× and 1×
  // with multisampling back on. Phones keep 1.25× → 1×. (All the scripts, chain physics included, take under 1 ms a frame.)
  const dpr = devicePixelRatio || 1;
  const QUALITY = !mobile && dpr >= 1.5
    ? [{ pr: Math.min(dpr, 2), samples: 0 }, { pr: 1.75, samples: 0 }, { pr: 1.5, samples: 0 }, { pr: 1.25, samples: 4 }, { pr: 1, samples: 4 }]
      .filter((q, i) => i === 0 || q.pr < Math.min(dpr, 2))
    : dpr >= 1.25 ? [{ pr: 1.25, samples: 4 }, { pr: 1, samples: 4 }] : [{ pr: 1, samples: 4 }];
  let level = 0;
  renderer.setPixelRatio(QUALITY[0].pr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;
  // The glass re-renders what is behind it, then blurs it (it's frosted), so that picture can be drawn smaller
  // without any visible change: half size on retina computers, where it saves the most. (The petals' own edges and
  // folds are drawn at full sharpness either way.)
  if ('transmissionResolutionScale' in renderer) renderer.transmissionResolutionScale = mobile ? 0.75 : QUALITY[0].samples ? 1 : 0.5;

  renderer.localClippingEnabled = true; // used by the Reimagine sweep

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
  // the drift (see DRIFT): called every frame with the time and the look being worn
  const lit = [key, back, fill].map((l) => ({ l, color: l.color.clone(), power: l.intensity, at: l.position.clone() }));
  const tints = LOOKS[0].drift.map((c) => new THREE.Color(c)), tint = new THREE.Color(), goal = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
  let driftT = 0;
  const driftLight = (t, look, set) => {
    if (!DRIFT.on || reduce) return;
    const dt = Math.min(0.1, Math.max(0, t - driftT)); driftT = t;
    tints.forEach((c, i) => c.lerp(goal.set(look.drift[i]), 1 - Math.exp(-dt * 2.5))); // a new look's tints ease in
    const w = (Math.PI * 2 / DRIFT.seconds) * t, sway = Math.sin(w), slow = Math.sin(w * 0.62 + 1.1) - Math.sin(1.1); // two paces, so it never quite repeats
    scene.environmentRotation.set(0.25 * slow, DRIFT.turn * sway, 0);
    lit.forEach(({ l, color, power, at }, i) => {
      const part = [DRIFT.key, DRIFT.back, DRIFT.fill][i];
      tint.lerpColors(tints[0], tints[1], 0.5 + 0.5 * Math.sin(w + i * 2.1)); // each light is at its own point between the two
      l.color.lerpColors(color, tint, part);
      l.intensity = power * (i === 2 ? 1.8 + 0.8 * sway : 1);
      l.position.copy(at).applyAxisAngle(UP, (i === 1 ? -0.5 : 0.5) * sway);
    });
    if (set && look.film) for (const m of [set.shell, set.core]) { // (only looks marked `film`: in the others it strays into green)
      m.userData.film ??= m.iridescenceThicknessRange.slice();
      const k = 1 + DRIFT.film * sway; m.iridescenceThicknessRange = m.userData.film.map((v) => v * k);
    }
  };

  // Soft bloom: only the brightest parts (the inner glow) bleed light into the dark around them.
  // the effects render into an off-screen image, which skips the canvas's own antialiasing: it gets its own
  // multisampling when the quality step asks for it (see QUALITY)
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * renderer.getPixelRatio(),
    innerHeight * renderer.getPixelRatio(), { type: THREE.HalfFloatType, samples: QUALITY[0].samples }));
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
  const shell = (L = LOOKS[0], glow = L.glow.core) => new THREE.MeshPhysicalMaterial({
    ...col(L.shell), side: THREE.DoubleSide,
    emissive: new THREE.Color(glow), emissiveIntensity: 0,
  });
  const core = (glow, L = LOOKS[0]) => new THREE.MeshPhysicalMaterial({
    ...col(L.core), side: THREE.DoubleSide,
    emissive: new THREE.Color(glow), emissiveIntensity: 0,
  });
  // The Reimagine sweep: while the flower changes, its old material is cut away above a rising line (`above`) and
  // its new one, drawn on a copy of each part, below it (`below`), with a seam of light along the line.
  // At rest, `above` sits far below the flower, so nothing is cut.
  const above = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e4);
  const below = new THREE.Plane(new THREE.Vector3(0, -1, 0), -1e4);
  const seam = { seamColor: { value: new THREE.Color(LOOKS[0].seam) }, seamAmount: { value: 0 }, seamBand: { value: SWEEP.band } };
  // Every flower material: the seam, and on the shell "lit from inside": the glow is strongest where you look
  // straight through the glass (the middle of a petal) and fades toward the edges, the way light inside a frosted
  // lamp shows. (GLOW_INSIDE is a define, so the two kinds get separate shader programs.)
  // The opal wash (looks with `opal`): a milky play of colour cycling softly through soft white, pearl, pastel blue
  // and a subtle green, set by the angle you see each part of the petal at and its place on the flower, drifting
  // slowly over time, and stronger toward the edges, where real opal shows its colour.
  const opalTime = { value: 0 };
  // dissolving (the flower giving way to points of light): 0 whole … 1 gone, eaten away in soft patches with a faint lit edge
  const dissolve = { uDissolve: { value: 0 }, uFlowerInv: { value: new THREE.Matrix4() } };
  const flowerMat = (m, inside, opal = 0) => {
    if (inside) m.defines = { ...m.defines, GLOW_INSIDE: '' };
    if (opal) m.defines = { ...m.defines, OPAL: '' };
    m.clippingPlanes = [above];
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, seam, dissolve, { opalTime, opalAmount: { value: opal } });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uFlowerInv; varying vec3 vPlace;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (uFlowerInv * modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          float eaten = 1.0;
          if (uDissolve > 0.0) {
            eaten = patches(vPlace * 3.4) * 0.6 + patches(vPlace * 13.0) * 0.4 - (uDissolve * 1.16 - 0.08);
            if (eaten < 0.0) discard;
          }`)
        .replace('void main() {', `uniform float uDissolve; varying vec3 vPlace;
        float spot(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float patches(vec3 p) {            // smooth noise, 0–1
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(spot(i), spot(i + vec3(1,0,0)), f.x), mix(spot(i + vec3(0,1,0)), spot(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(spot(i + vec3(0,0,1)), spot(i + vec3(1,0,1)), f.x), mix(spot(i + vec3(0,1,1)), spot(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        uniform vec3 seamColor; uniform float seamAmount, seamBand, opalTime, opalAmount;
        vec3 opalTone(float t) {          // soft white → pearl → pastel blue → subtle green → back, blended smoothly
          t = fract(t) * 4.0;
          vec3 c0 = vec3(0.93, 0.95, 0.98), c1 = vec3(0.97, 0.88, 0.93), c2 = vec3(0.55, 0.76, 1.0), c3 = vec3(0.58, 0.93, 0.76);
          float f = smoothstep(0.0, 1.0, fract(t));
          if (t < 1.0) return mix(c0, c1, f); if (t < 2.0) return mix(c1, c2, f); if (t < 3.0) return mix(c2, c3, f); return mix(c3, c0, f);
        }
        void main() {`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef GLOW_INSIDE
          float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
          totalEmissiveRadiance *= mix(0.25, 1.0, pow(facing, 1.6));
        #endif
        #ifdef OPAL
          vec3 on = normalize(normal), ov = normalize(vViewPosition);
          float opalEdge = 1.0 - abs(dot(on, ov));
          float ot = opalEdge * 1.5 + dot(on, vec3(0.35, 0.55, 0.25)) * 0.9 + vViewPosition.y * 0.22 + opalTime * 0.025;
          vec3 opalCol = opalTone(ot);
          totalEmissiveRadiance += opalCol * opalAmount * 0.35 * (0.25 + 0.75 * opalEdge);
        #endif
        if (uDissolve > 0.0) totalEmissiveRadiance += seamColor * 0.35 * smoothstep(0.07, 0.0, eaten) * min(1.0, uDissolve * 6.0);
        #if NUM_CLIPPING_PLANES > 0
          float seamD = (clippingPlanes[0].w - dot(vClipPosition, clippingPlanes[0].xyz)) / seamBand;
          totalEmissiveRadiance += seamColor * seamAmount * exp(-seamD * seamD);
        #endif`)
        .replace('#include <opaque_fragment>', `
        #ifdef OPAL
          outgoingLight *= mix(vec3(1.0), opalCol * 1.06, min(0.8, opalAmount * (1.6 + 1.4 * opalEdge))); // the colour shows in the white, most at the edges
        #endif
        #include <opaque_fragment>`);
    };
    return m;
  };
  // one set of the three flower materials per look
  const makeSet = (L) => {
    // the heart: satin threads and velvety anthers, solid rather than glass, so they stay crisp however fine they are
    const heart = flowerMat(new THREE.MeshPhysicalMaterial({ color: L.thread, roughness: 0.42, sheen: 0.35, sheenRoughness: 0.4,
      sheenColor: new THREE.Color(L.glow.heart), clearcoat: 0.25, clearcoatRoughness: 0.35, envMapIntensity: 0.45, side: THREE.DoubleSide,
      emissive: new THREE.Color(L.glow.heart), emissiveIntensity: 0 }), false);
    const base = heart.onBeforeCompile, pollen = { value: new THREE.Color(L.pollen) };
    heart.onBeforeCompile = (shader) => {
      base(shader);
      shader.uniforms.pollenColor = pollen;
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float pollen; varying float vPollen;\nvoid main() { vPollen = pollen;');
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform vec3 pollenColor; varying float vPollen;\nvoid main() {')
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, pollenColor, clamp(vPollen, 0.0, 1.0));');
    };
    return { look: L, shell: flowerMat(shell(L), true, L.opal?.shell ?? 0), core: flowerMat(core(L.glow.core, L), false, L.opal?.core ?? 0), heart };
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
  let sets = [], lookIndex = 0, sweep = null;
  api.lineColor = { value: new THREE.Color(LOOKS[0].line) }; // the leaves, seed and sprout share it
  api.lightColor = { value: new THREE.Color(LOOKS[0].light) }; // the seed scene's light (seed.js, scroll.js)
  api.looks = LOOKS.map((l) => l.name);
  api.render = () => composer.render();
  api.dissolve = (v) => { dissolve.uDissolve.value = v; };


  const PART_NAME = /^(threads|glass_petal_\d+|silver_petal_\d+|inner_cup|stamens|base)/;
  const partName = (o) => { for (let x = o; x; x = x.parent) { const m = x.name.match(PART_NAME); if (m) return m[1]; } return o.name; };

  api.ready = loadModel(MODEL_URL).then((gltf) => {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const k = 3.4 / Math.max(size.x, size.y, size.z);
    model.scale.setScalar(k);
    model.position.copy(center).multiplyScalar(-k);
    model.add(root);

    // (the heart has a material of its own, so it can glow on its own as the bud closes)
    sets = LOOKS.map(makeSet);
    Object.assign(mats, sets[0]);
    const meshes = [];
    root.traverse((m) => { if (m.isMesh) meshes.push(m); });
    // the fine stamens and style (stamens.js) take the place of the model's own, which stay hidden (the stem still
    // follows where they are)
    const threads = new THREE.Mesh(makeStamens());
    threads.name = 'threads';
    root.add(threads); meshes.push(threads);
    for (const m of meshes) {
      const name = partName(m);
      const group = name.startsWith('glass') ? 'glass' : 'silver';
      const role = group === 'glass' ? 'shell' : name === 'threads' ? 'heart' : 'core';
      m.material = mats[role];
      m.renderOrder = group === 'glass' ? 2 : 0;
      if (name === 'stamens') m.visible = false;
      // its copy for the Reimagine sweep: same shape (sharing the opening/closing), hidden until a change
      const twin = new THREE.Mesh(m.geometry, m.material);
      twin.morphTargetInfluences = m.morphTargetInfluences;
      twin.renderOrder = m.renderOrder;
      twin.visible = false;
      m.add(twin);
      const budIndex = m.morphTargetDictionary?.bud ?? 0;
      m.geometry.computeBoundingBox();
      parts.push({ name, group, role, mesh: m, twin, pivot: m, budIndex, center: m.geometry.boundingBox.getCenter(new THREE.Vector3()),
        verts: m.geometry.attributes.position.count, glassMat: m.material });
    }
    // api.prepare() gets every look's shaders ready, so the first change doesn't stutter. It is called when the
    // pointer reaches the Reimagine button, not on load: compiling them then slowed the opening seconds.
    let prepared = false;
    api.prepare = () => {
      if (prepared) return; prepared = true;
      const warm = new THREE.Group();
      for (const set of sets.slice(1)) for (const r of ['shell', 'core', 'heart']) warm.add(new THREE.Mesh(meshes[0].geometry, set[r]));
      renderer.compileAsync?.(warm, cam, scene).catch(() => {});
    };
    parts.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    // the order petals unfold in: outer petals, inner petals, then cup, stamens (the base moves with the first)
    const rank = (n) => (n.startsWith('glass') ? 0 : n.startsWith('silver') ? 1 : n === 'inner_cup' ? 2 : n === 'threads' ? 3 : -1);
    const names = [...new Set(parts.map((p) => p.name))].filter((n) => rank(n) >= 0)
      .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, undefined, { numeric: true }));
    const span = 1 - UNFOLD.window;
    for (const p of parts) {
      const i = names.indexOf(p.name === 'stamens' ? 'threads' : p.name);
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
    // A petal's skin, after the seed: nearly clear, with no outline and no shine: a faint film, a little lighter where
    // it turns away from you, and a faint grain of veins fanning from base to tip. In the look's line colour, like the seed.
    const skin = () => new THREE.ShaderMaterial({
      uniforms: { uColor: api.lineColor, uOpacity: { value: 0 } },
      side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; varying vec3 vN, vV;
        void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; varying vec3 vN, vV;
        void main() {
          float a = abs(vUv.x * 2.0 - 1.0), t = vUv.y;                     // across 0 (middle) … 1 (edge); base 0 … tip 1
          float fw = max(fwidth(a), 1e-4);
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
          float wave = vUv.x * 9.0 + sin(t * 7.0 + vUv.x * 5.0) * 0.18;    // the grain: slightly wandering veins
          float vein = pow(0.5 + 0.5 * cos(wave * 6.2832), 10.0) * (1.0 - smoothstep(0.25, 0.7, fwidth(wave)));
          float mid = 1.0 - smoothstep(0.5, 1.8, a / fw);
          float body = 0.03 + 0.05 * pow(a, 3.0);                          // a faint film, a little denser at the edges
          float light = min(rim, 0.6) * 0.34 + vein * (0.05 + 0.12 * rim + 0.05 * a) + mid * 0.1 * (1.0 - t) + body;
          gl_FragColor = vec4(uColor * light * uOpacity, 1.0);
        }`,
    });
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
      const x = side * hx * (1 + PETALS.overhang - (mobile ? 0 : PETALS.inset) - rand() * (PETALS.band + PETALS.overhang));
      const y = ((Math.floor(i / 2) + 0.15 + rand() * 0.7) / Math.ceil((n + PETALS.late) / 2) - 0.5) * 2 * hy;
      const mat = skin(), opacity = 0.5 + rand() * 0.2; // quiet: part of the background, never bright
      const m = new THREE.Mesh(kinds[i % kinds.length], mat);
      m.position.set(x, y, -d);
      m.rotation.set(rand() * 6.3, rand() * 6.3, rand() * 6.3);
      const size = hy * 2 * (PETALS.size[0] + rand() * (PETALS.size[1] - PETALS.size[0]));
      m.scale.set(size * (0.85 + rand() * 0.3), size, size);
      m.renderOrder = -1;
      m.userData = {
        hy, d, y0: y, x0: x, late, opacity, apart: 1, // apart: 1 shown, 0 dissolved (it overlapped another)
        parallax: hy * 2 * PETALS.parallax,                         // how far it moves over the whole page's scroll
        vy: -(0.02 + rand() * 0.04),                                 // drifting slowly down, like falling petals
        spin: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.2),
        phase: rand() * 6.3,
      };
      petals.add(m);
    }
  }
  // Petals that drift over one another: the farther one dissolves gradually until they part, then comes back.
  // Checked on screen, nearest first; a petal only gives way to one that is itself staying.
  const OVERLAP = { reach: 0.42, fade: 0.7 }; // reach: a petal's footprint radius, as a share of its length; fade: per second
  const byDepth = () => petals.children.slice().sort((a, b) => a.userData.d - b.userData.d);
  let order = null;
  const settleOverlaps = (dt, pastHero) => {
    order ||= byDepth();
    const kept = [];
    for (const m of order) {
      const u = m.userData;
      if (u.late && pastHero < 0.01) { u.apart = 0; continue; }
      // where it is on screen, in half-screen-heights (all petals share one view, so this compares across depths)
      const x = m.position.x / u.hy, y = m.position.y / u.hy, r = (m.scale.y * OVERLAP.reach) / u.hy;
      const hit = kept.some((k) => Math.hypot(k.x - x, k.y - y) < k.r + r);
      if (!hit) kept.push({ x, y, r });
      const goal = hit ? 0 : 1;
      u.apart += Math.sign(goal - u.apart) * Math.min(Math.abs(goal - u.apart), dt * OVERLAP.fade);
    }
  };

  // Scrolling is a breeze: it carries the petals along with it, leans them into it, and parts them a little to the
  // sides; nearer petals feel it more. When the scroll stops, they swing back past their rest and settle (a soft spring).
  const BREEZE = { carry: 0.45, lean: 0.55, part: 0.07, stiff: 16, damp: 4.2, max: 1.6 };
  const wind = { v: 0, vel: 0, y: null };
  let last = 0, lastScroll = 0, flutter = 0;
  // pastHero: 0 on the opening screen → 1 once scrolled a screen down (brings in the second set of petals)
  // show: 1 = petals shown, 0 = all faded out (the seed part has none)
  api.updatePetals = (t, scrollProgress = 0, pastHero = 1, show = 1) => {
    petals.visible = show > 0.01;
    petals.position.copy(cam.position);
    petals.quaternion.copy(cam.quaternion);
    const dt = Math.min(0.05, t - last); last = t;
    if (stem && !reduce) stem.leaves.rotation.set(Math.sin(t * 0.5) * LEAVES.sway, 0, Math.sin(t * 0.37 + 1) * LEAVES.sway);
    // scrolling stirs the air: petals tumble a little faster for a moment, then settle
    flutter = flutter * Math.exp(-dt * 2) + Math.abs(scrollProgress - lastScroll) * 300;
    lastScroll = scrollProgress;
    // the breeze follows the scroll speed (screens a second, + when scrolling down); a jump in the page is ignored
    const sy = scrollY / innerHeight, moved = wind.y === null ? 0 : sy - wind.y; wind.y = sy;
    const gust = dt > 0 && Math.abs(moved) < 0.8 ? Math.max(-BREEZE.max, Math.min(BREEZE.max, moved / dt)) : 0;
    wind.vel += ((gust - wind.v) * BREEZE.stiff - wind.vel * BREEZE.damp) * dt;
    wind.v += wind.vel * dt;
    for (const m of petals.children) {
      const u = m.userData;
      if (!reduce) {
        const k = 1 + Math.min(4, flutter);
        const near = 1.3 - 0.6 * (u.d - PETALS.depth[0]) / Math.max(0.01, PETALS.depth[1] - PETALS.depth[0]), w = wind.v * near;
        u.lean ??= 0;
        u.y0 += (u.vy + w * u.hy * BREEZE.carry) * dt;                                           // the slow fall
        m.position.x = u.x0 + Math.sin(t * 0.25 + u.phase) * u.hy * 0.04 + Math.sign(u.x0) * Math.abs(w) * u.hy * BREEZE.part;   // and a gentle sway, staying at its edge
        m.rotation.x += u.spin.x * dt * k; m.rotation.y += u.spin.y * dt * k; m.rotation.z += u.spin.z * dt * k;
        // the lean is added on top of the slow tumble, and taken off again as the breeze drops
        const lean = w * BREEZE.lean * Math.sign(u.x0), d = lean - u.lean; u.lean = lean;
        m.rotation.z += d; m.rotation.x += d * 0.6;
      }
      // scrolling carries them up the screen; off the top, they come back in from below
      const H = u.hy * 2.4, y = u.y0 + scrollProgress * u.parallax + H / 2;
      m.position.y = ((y % H) + H) % H - H / 2;
    }
    settleOverlaps(reduce ? 1 : dt, pastHero);
    for (const m of petals.children) {
      const u = m.userData, a = u.apart * u.apart * (3 - 2 * u.apart); // eased, so it dissolves softly
      const shown = m.material.uniforms.uOpacity.value = u.opacity * show * a * (u.late ? pastHero : 1);
      m.visible = shown > 0.002;
    }
  };
  api.petals = petals;

  // The stem. The model's own is a short blunt stub; it's hidden, and a real one grows from the same spot instead:
  // a swollen receptacle that the petals sit in, narrowing into a short neck (not drawn: only its frame is used),
  // with the leafy stem below.
  // It follows the flower as it opens and closes: each frame it's placed at the stub's (morphed) centre, pointing
  // away from the heart of the flower.
  let stem = null;
  const leafGlow = { value: 0 };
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
    loadModel(LEAVES.url).then((g) => {
      const plant = g.scene.clone(true);
      plant.traverse((m) => {
        if (!m.isMesh) return;
        m.material = lineDrawn(m.material, { color: api.lineColor, strength: leafGlow,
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
  api.update = (t = 0) => {
    opalTime.value = t;
    driftLight(t, LOOKS[lookIndex], mats.shell && mats);
    flower.updateMatrixWorld();
    dissolve.uFlowerInv.value.copy(flower.matrixWorld).invert();
    leafGlow.value = LEAVES.line.strength * (1 - Math.min(1, dissolve.uDissolve.value * 1.3));
    const b = state.bloom;
    for (const p of parts) {
      if (!p.mesh.morphTargetInfluences) continue;
      const f = (b - p.start) / UNFOLD.window;
      p.mesh.morphTargetInfluences[p.budIndex] = 1 - unfurl(f);
    }
    // inner glow: faint when open, full in the closed bud
    const g = ease(1 - b), mix = (k, L) => GLOW_OPEN[k] + (GLOW_BUD[k] - GLOW_OPEN[k]) * g + (L.lift?.[k] ?? 0);
    const glow = (set) => { for (const k of ['shell', 'core', 'heart']) set[k].emissiveIntensity = mix(k, set.look); };
    let bloom = mix('bloom', LOOKS[lookIndex]);
    if (sweep) {
      // the new look rises up the flower from the stem to the petal tips; the leaves change first
      const t = Math.min(1, (performance.now() - sweep.start) / sweep.ms), e = t * t * (3 - 2 * t);
      const front = sweep.y0 + (sweep.y1 - sweep.y0) * e;
      above.constant = -front; below.constant = front;
      seam.seamAmount.value = SWEEP.glow * Math.sin(Math.PI * Math.min(1, t * 1.15));
      api.lineColor.value.lerpColors(sweep.fromLine, sweep.toLine, Math.min(1, e / 0.4));
      api.lightColor.value.lerpColors(sweep.fromLight, sweep.toLight, e);
      glow(sets[sweep.from]);
      bloom = mix('bloom', LOOKS[sweep.from]) * (1 - e) + bloom * e;
      if (t >= 1) endSweep();
    }
    if (mats.shell) glow(mats);
    bloomPass.strength = bloom;
    placeStem();
  };

  // Reimagine: change the flower to the next look (returns its name)
  const flowerBox = new THREE.Box3();
  function wear(set, twins) {
    for (const p of parts) (twins ? p.twin : p.mesh).material = set[p.role];
    for (const r of ['shell', 'core', 'heart']) set[r].clippingPlanes = [twins ? below : above];
  }
  function endSweep() {
    wear(sets[lookIndex], false);
    for (const p of parts) p.twin.visible = false;
    above.constant = 1e4; below.constant = -1e4;
    seam.seamAmount.value = 0;
    api.lineColor.value.set(LOOKS[lookIndex].line);
    api.lightColor.value.set(LOOKS[lookIndex].light);
    sweep = null;
  }
  api.reimagine = () => {
    if (!sets.length) return LOOKS[lookIndex].name;
    if (sweep) endSweep();
    const from = lookIndex;
    lookIndex = (lookIndex + 1) % LOOKS.length;
    Object.assign(mats, sets[lookIndex]);
    flowerBox.makeEmpty();
    for (const p of parts) if (p.mesh.visible) flowerBox.expandByObject(p.mesh, false);
    seam.seamColor.value.set(LOOKS[lookIndex].seam);
    sweep = { from, start: performance.now(), ms: reduce ? 1 : SWEEP.duration * 1000,
      y0: flowerBox.min.y - 0.15, y1: flowerBox.max.y + 0.15,
      fromLine: new THREE.Color(LOOKS[from].line), toLine: new THREE.Color(LOOKS[lookIndex].line),
      fromLight: api.lightColor.value.clone(), toLight: new THREE.Color(LOOKS[lookIndex].light) };
    wear(sets[from], false);
    wear(sets[lookIndex], true);
    for (const p of parts) p.twin.visible = true;
    return LOOKS[lookIndex].name;
  };

  function applyQuality() {
    const q = QUALITY[level];
    for (const t of [composer.renderTarget1, composer.renderTarget2]) { t.samples = q.samples; t.dispose(); }
    renderer.setPixelRatio(q.pr); composer.setPixelRatio(q.pr);
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  }
  // Watch the frame rate: if it stays under ~45 a second for two stretches in a row, step down one quality level
  // (never back up, so it doesn't flicker between two). The first seconds after loading are slow at any sharpness (files
  // loading, the opening animation), so it starts 7 s after the flower has loaded, and skips
  // stretches where the tab was hidden or one long pause (a file loading, a jump in the page) would skew the count.
  if (QUALITY.length > 1) {
    let start = 0, frames = 0, prev = 0, slow = 0, wait = Infinity;
    const watch = (now) => {
      if (now > wait) {
        if (!start || now - prev > 200 || document.hidden) { start = now; frames = 0; }
        else if (++frames && now - start > 2000) {
          slow = frames * 1000 / (now - start) < 45 ? slow + 1 : 0;
          if (slow >= 2) { level++; applyQuality(); slow = 0; wait = now + 2000; }
          start = 0;
        }
      }
      prev = now;
      if (level < QUALITY.length - 1) requestAnimationFrame(watch);
    };
    api.ready.then(() => { wait = performance.now() + 7000; requestAnimationFrame(watch); });
  }
  // Rebuild the off-screen images once the flower has loaded and drawn a frame. As first set up they draw ~25% slower
  // (44 frames a second instead of 60 at the same size, measured); rebuilding them at the same size clears it.
  api.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(applyQuality)));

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
