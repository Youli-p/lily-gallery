import * as THREE from 'three';
import { lineDrawn, loadModel } from './lily.js';

// The seed scene, after Noomo's bird becoming the fur: once the bud has risen straight, it shrinks away and a
// seed takes its place on screen, drawn in glowing line-work, with a shaft of light falling on it. As you keep
// scrolling it brightens a little (grow). Then the seed leaves with the story on the way to Digital Art.
// It is placed in screen space every frame, at the spot where the flower was.

const SEED = {
  url: '/models/seed.glb',  // made with Tripo, shrunk by blender/prepare_seed.mjs (1 unit tall, base at y 0)
  depth: 3.2,               // distance in front of the camera
  size: 0.36,               // seed length
  lift: -0.24,              // where the seed comes to rest, relative to the flower's spot: up above the text (screen fraction)
  fromHead: 0.16,           // where it first appears, relative to its rest: at the flower's spot, then it floats up
  line: { color: 0xd4ccff, strength: 1.0, sharp: 2.2, veins: 2.2 }, // the seed's line-work, like the lily's leaves
  // After Noomo's feather: once the seed has appeared, a shaft of light falls on it from above
  // and motes of light drift up around it. All in the line-work's colour (so they change with Reimagine).
  light: {
    beam: { width: 1.3, height: 2.6, strength: 0.14 },   // the shaft (world units, at the seed's depth)
    spill: { width: 4.2, height: 4.0, y: 0.75, strength: 0.045 }, // the faint wash where the shaft meets the dark
    tint: { beam: 0.35, motes: 0.6, seed: 0.8 },          // how much of the line-work colour each keeps (the rest: the scene's)
    motes: { count: 130, width: 3.2, height: 2.4, depth: 0.9, size: 5, rise: 0.05, strength: 0.55 }, // size: pixels across
  },
  // once the story asks "How does an idea keep growing?", many more motes rise round the seed for a moment (the
  // same way as the drifting ones), then everything is as before. Once per pass.
  burst: { count: 520, life: 4, push: 0.45, strength: 0.8 },
};

// soft light, added on top of what is behind it
const lightMat = (uniforms, vertexShader, fragmentShader) => new THREE.ShaderMaterial({
  uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});

export function createSeed(lily) {
  const { scene, cam } = lily;
  const root = new THREE.Group();
  root.visible = false;
  root.renderOrder = 3;
  scene.add(root);

  // the seed: the model, centred on its middle, drawn in the same glowing line-work as the lily's
  // leaves: its outline and (through its normal map) its grain in light. It brightens a little as the scene goes on.
  const seed = new THREE.Group();
  root.add(seed);
  const seedGlow = { value: 0 };
  // far down the page, so it waits for the flower: less to download during the opening
  lily.ready.catch(() => {}).then(() => loadModel(SEED.url)).then((gltf) => {
    const model = gltf.scene;
    model.position.y = -0.5;
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.material = lineDrawn(o.material, { ...SEED.line, color: col.seed, strength: seedGlow, fade: [-1000, -999] });
      o.renderOrder = 3;
    });
    seed.add(model);
  });

  // the light: the shaft above the seed, and the drifting motes
  const L = SEED.light;
  // After Noomo's feather: the light is the scene's own colour, brightened (the soft glow behind it, `mood`), so it
  // reads as part of the page rather than laid on it; a touch of the line-work colour keeps it with Reimagine.
  // The seed's edges and the motes take a little of the same colour, as if lit by it.
  const col = { mood: { value: new THREE.Color() }, beam: { value: new THREE.Color() },
    motes: { value: new THREE.Color() }, seed: { value: new THREE.Color() } };
  const glow = { uTime: { value: 0 }, uAmount: { value: 0 }, uColor: col.beam };
  const quadVS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(L.beam.width, L.beam.height), lightMat(glow, quadVS, `
    uniform float uTime, uAmount; uniform vec3 uColor; varying vec2 vUv;
    void main() {
      // like daylight through a gap: soft to the sides and a little wider lower down, with only a faint core;
      // it fades in gently from its foot (just short of the seed's tip) and thins out toward the top
      float w = mix(1.2, 0.8, vUv.y);                                              // wider lower down
      float across = exp(-pow((vUv.x - 0.5) * 5.0 / w, 2.0)) * smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x);
      float core = exp(-pow((vUv.x - 0.5) * 18.0 / w, 2.0)) * 0.18;               // a faint, finer core
      float along = smoothstep(0.0, 0.09, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 0.9);
      float shimmer = 0.94 + 0.06 * sin(uTime * 0.9 + vUv.y * 7.0);               // a slow, slight waver
      gl_FragColor = vec4(uColor * (across + core) * along * shimmer * uAmount * ${L.beam.strength.toFixed(3)}, 1.0);
    }`));
  beam.position.y = L.beam.height / 2 - 0.15; // its foot is a little short of the seed's tip (the seed is 0.36 long, centred)
  beam.renderOrder = 1;
  const M = L.motes, mp = new Float32Array(M.count * 3), ms = new Float32Array(M.count);
  for (let i = 0; i < M.count; i++) {
    // more of them near the middle, like dust caught in the shaft
    const x = (Math.random() - 0.5) * M.width * (Math.random() < 0.5 ? 0.4 : 1);
    mp.set([x, Math.random() * M.height - 0.6, (Math.random() - 0.5) * M.depth], i * 3);
    ms[i] = Math.random();
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  mg.setAttribute('seed', new THREE.BufferAttribute(ms, 1));
  const motes = new THREE.Points(mg, lightMat({ ...glow, uColor: col.motes, uScale: { value: 1 } }, `
    uniform float uTime, uScale; attribute float seed; varying float vTw, vFade;
    void main() {
      vec3 p = position;
      p.y = mod(p.y + 0.6 + uTime * ${M.rise.toFixed(3)} * (0.5 + seed), ${M.height.toFixed(3)}) - 0.6;   // drifting up, round again
      p.x += sin(uTime * 0.4 + seed * 30.0) * 0.04;
      vFade = smoothstep(-0.6, -0.3, p.y) * (1.0 - smoothstep(${(M.height - 1.2).toFixed(3)}, ${(M.height - 0.6).toFixed(3)}, p.y));
      vTw = 0.45 + 0.55 * sin(uTime * (1.0 + seed * 2.0) + seed * 40.0);                        // twinkling
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = ${M.size.toFixed(1)} * (0.4 + seed) * uScale / -mv.z;
      gl_Position = projectionMatrix * mv;
    }`, `
    uniform float uAmount; uniform vec3 uColor; varying float vTw, vFade;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      float a = exp(-d * d * 4.0) * vTw * vFade * uAmount * ${M.strength.toFixed(3)};
      gl_FragColor = vec4(uColor * a, 1.0);
    }`));
  motes.frustumCulled = false;
  motes.renderOrder = 1;
  const lights = new THREE.Group();
  // the spill: where the shaft meets the page it widens into a very faint wash of the same colour, with no edge,
  // so the light seems to fill the dark round it (taller than wide, centred on the shaft, not a ring round the seed)
  const S = L.spill;
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(S.width, S.height), lightMat({ ...glow, uColor: col.mood }, quadVS, `
    uniform float uAmount; uniform vec3 uColor; varying vec2 vUv;
    void main() {
      vec2 d = (vUv - vec2(0.5, 0.42)) * vec2(2.0, 2.0);
      float g = exp(-(d.x * d.x * 3.2 + d.y * d.y * 1.6)) * smoothstep(1.0, 0.6, length(vUv - 0.5) * 2.0);
      gl_FragColor = vec4(uColor * g * uAmount * ${S.strength.toFixed(3)}, 1.0);
    }`));
  spill.position.set(0, S.y, -0.2);
  spill.renderOrder = 0;
  lights.add(spill, beam, motes);
  root.add(lights);

  // the burst: for a moment many more motes, rising the same way as the drifting ones (from round the seed,
  // more of them low down), with a quick upward push at first that eases to the motes' own pace, then fading
  const B = SEED.burst, bp = new Float32Array(B.count * 3), bs = new Float32Array(B.count);
  for (let i = 0; i < B.count; i++) {
    const x = (Math.random() - 0.5) * M.width * (Math.random() < 0.6 ? 0.35 : 0.8);
    bp.set([x, -0.5 + Math.pow(Math.random(), 1.6) * 1.5, (Math.random() - 0.5) * M.depth], i * 3);
    bs[i] = Math.random();
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
  bg.setAttribute('seed', new THREE.BufferAttribute(bs, 1));
  const burstU = { uTime: glow.uTime, uAge: { value: 1 }, uScale: { value: 1 }, uShow: { value: 0 }, uColor: col.motes };
  const burst = new THREE.Points(bg, lightMat(burstU, `
    uniform float uTime, uAge, uScale; attribute float seed; varying float vA;
    void main() {
      float s = uAge * ${B.life.toFixed(2)};                                   // seconds since the burst began
      vec3 p = position;
      p.y += s * ${M.rise.toFixed(3)} * (0.5 + seed) + ${B.push.toFixed(3)} * (0.5 + seed) * (1.0 - exp(-s * 1.4));
      p.x += sin(uTime * 0.4 + seed * 30.0) * 0.04;                             // the same sway as the motes
      float fade = smoothstep(-0.6, -0.3, p.y) * (1.0 - smoothstep(${(M.height - 1.2).toFixed(3)}, ${(M.height - 0.6).toFixed(3)}, p.y));
      float life = smoothstep(0.0, 0.08, uAge) * (1.0 - smoothstep(0.35 + 0.4 * seed, 1.0, uAge));
      vA = fade * life * (0.45 + 0.55 * sin(uTime * (1.0 + seed * 2.0) + seed * 40.0)); // twinkling, like the motes
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = ${M.size.toFixed(1)} * (0.4 + seed) * uScale / -mv.z;
      gl_Position = projectionMatrix * mv;
    }`, `
    uniform float uShow; uniform vec3 uColor; varying float vA;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      gl_FragColor = vec4(uColor * exp(-d * d * 4.0) * vA * uShow * ${B.strength.toFixed(3)}, 1.0);
    }`));
  burst.frustumCulled = false;
  burst.renderOrder = 1;
  burst.visible = false;
  lights.add(burst);
  let burstAt = null, burstAsk = false; // when the current burst began (in the scene's clock)

  const fwd = new THREE.Vector3(), v = new THREE.Vector3();
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // x, y: the flower's spot on screen (offset from the centre, fraction of the viewport, +y down)
  // show: 0–1, the seed appearing; grow: 0–1, how far the scene has gone (it brightens); light: 0–1, the shaft of light and the motes
  const tmp = new THREE.Color();
  // mood: the scene's glow colour [r, g, b] (0–255, kept dark): its hue at full strength, a little toward white like light
  function setColours(mood) {
    const [r, g, b] = mood, m = Math.max(r, g, b, 1);
    col.mood.value.setRGB(r / m, g / m, b / m).lerp(tmp.setRGB(1, 1, 1), 0.25);
    const line = lily.lineColor.value, T = SEED.light.tint;
    col.beam.value.copy(col.mood.value).lerp(line, T.beam);
    col.motes.value.copy(col.mood.value).lerp(line, T.motes);
    col.seed.value.copy(col.mood.value).lerp(line, T.seed);
  }

  // charge: 0–1, it fills with light; fall: 0–1, it drops to `to` (its spot on screen, like y); leave: 0–1, gone into the ground (dawn.js)
  function update(t, { x, y, show, grow, light = 0, charge = 0, fall = 0, to = 0, leave = 0, mood = [21, 20, 42] }) {
    root.visible = show > 0.001;
    cam.updateMatrixWorld();
    cam.getWorldDirection(fwd);
    // the camera's view offset puts the flower at (x, y) from the screen centre, so the seed goes to that spot
    const tall = cam.aspect < 0.8 ? 0.8 : 1; // on phones the text is taller and the menu closer: rise less
    const drop = (SEED.lift + SEED.fromHead * (1 - show) ** 1.5) * tall; // appears at the heart, falls to rest
    const rest = y + drop, down = rest + (to - rest) * fall; // (screen fractions from the middle, down)
    update.at = 0.5 - down; update.rest = 0.5 - rest;
    v.set(x * 2, -down * 2, 0.5).unproject(cam).sub(cam.position).normalize();
    root.position.copy(cam.position).addScaledVector(v, SEED.depth / v.dot(fwd));
    root.quaternion.copy(cam.quaternion);
    if (!root.visible) return; // (its place is kept up to date: the flower's points gather there before it shows)
    setColours(mood);

    // the seed drops in a touch and swells into place, then breathes
    const fit = Math.min(1, Math.max(0.6, cam.aspect * 1.2)); // smaller on narrow (phone) screens
    const s = SEED.size * fit * (0.4 + 0.6 * smooth(0, 1, show)) * (1 + Math.sin(t * 1.6) * 0.03 * (1 - grow)) * (1 - 0.35 * fall);
    seed.scale.set(s * 0.85, s, s * 0.85);
    seed.position.y = (1 - show) * 0.06;
    seed.rotation.set(0.12, t * 0.25 + fall * 3, -0.18 * (1 - fall)); // it straightens as it falls
    seedGlow.value = SEED.line.strength * show * (1 + 0.15 * grow + 1.3 * charge) * (1 - leave);
    seed.visible = leave < 0.999;
    // the light sits round the seed (in the seed's own place, but not its turning or breathing)
    lights.position.copy(seed.position);
    lights.scale.setScalar(fit);
    glow.uTime.value = t;
    glow.uAmount.value = light * show * (1 - fall) ** 2;
    motes.material.uniforms.uScale.value = lily.renderer.getPixelRatio() * SEED.depth; // size in pixels at the seed's depth
    lights.visible = glow.uAmount.value > 0.001 || burst.visible;

    // the burst, if one is playing: it sits with the light, a little behind the seed
    if (burstAsk) { burstAt = t; burstAsk = false; }
    const age = burstAt === null ? 1 : (t - burstAt) / SEED.burst.life;
    burst.visible = age < 1;
    if (burst.visible) {
      burstU.uAge.value = age;
      burstU.uShow.value = show;
      burstU.uScale.value = motes.material.uniforms.uScale.value;
    }
    if (age >= 1) burstAt = null;
  }
  update.place = root.position;
  update.burst = () => { burstAsk = true; };
  return update;
}
