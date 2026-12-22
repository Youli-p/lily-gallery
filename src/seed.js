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
  // After Noomo's feather: once the seed has appeared, a shaft of light falls on it from above, it glows softly,
  // and motes of light drift up around it. All in the line-work's colour (so they change with Reimagine).
  light: {
    beam: { width: 1.3, height: 2.6, strength: 0.19 },   // the shaft (world units, at the seed's depth)
    halo: { size: 1.7, strength: 0.14 },                  // the glow round the seed
    motes: { count: 130, width: 3.2, height: 2.4, depth: 0.9, size: 5, rise: 0.05, strength: 0.55 }, // size: pixels across
  },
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
  loadModel(SEED.url).then((gltf) => {
    const model = gltf.scene;
    model.position.y = -0.5;
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.material = lineDrawn(o.material, { ...SEED.line, color: lily.lineColor, strength: seedGlow, fade: [-1000, -999] });
      o.renderOrder = 3;
    });
    seed.add(model);
  });

  // the light: the shaft above the seed, the glow behind it, and the drifting motes
  const L = SEED.light;
  const glow = { uTime: { value: 0 }, uAmount: { value: 0 }, uColor: lily.lineColor };
  const quadVS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(L.beam.width, L.beam.height), lightMat(glow, quadVS, `
    uniform float uTime, uAmount; uniform vec3 uColor; varying vec2 vUv;
    void main() {
      // brightest down the middle, soft to the sides, and fading fully to nothing before its plane ends (no hard edge)
      float across = exp(-pow((vUv.x - 0.5) * 5.5, 2.0)) * smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x);
      float core = exp(-pow((vUv.x - 0.5) * 26.0, 2.0)) * 0.5;            // and a finer, brighter core
      float along = smoothstep(0.0, 0.16, vUv.y) * pow(1.0 - vUv.y, 0.6);  // fades in just above the seed, out at the top
      float shimmer = 0.85 + 0.15 * sin(uTime * 1.3 + vUv.y * 9.0);
      gl_FragColor = vec4(uColor * (across + core) * along * shimmer * uAmount * ${L.beam.strength.toFixed(3)}, 1.0);
    }`));
  beam.position.y = L.beam.height / 2 - 0.08;
  beam.renderOrder = 1;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(L.halo.size, L.halo.size), lightMat(glow, quadVS, `
    uniform float uTime, uAmount; uniform vec3 uColor; varying vec2 vUv;
    void main() {
      float d = length(vUv - 0.5) * 2.0;
      float g = exp(-d * d * 5.0) * (1.0 - smoothstep(0.8, 1.0, d)) * (0.92 + 0.08 * sin(uTime * 1.6));
      gl_FragColor = vec4(uColor * g * uAmount * ${L.halo.strength.toFixed(3)}, 1.0);
    }`));
  halo.position.z = -0.05;
  halo.renderOrder = 1;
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
  const motes = new THREE.Points(mg, lightMat({ ...glow, uScale: { value: 1 } }, `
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
  lights.add(beam, halo, motes);
  root.add(lights);

  const fwd = new THREE.Vector3(), v = new THREE.Vector3();
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // x, y: the flower's spot on screen (offset from the centre, fraction of the viewport, +y down)
  // show: 0–1, the seed appearing; grow: 0–1, how far the scene has gone (it brightens); light: 0–1, the shaft of light and the motes
  return function update(t, { x, y, show, grow, light = 0 }) {
    root.visible = show > 0.001;
    if (!root.visible) return;
    cam.updateMatrixWorld();
    cam.getWorldDirection(fwd);
    // the camera's view offset puts the flower at (x, y) from the screen centre, so the seed goes to that spot
    const tall = cam.aspect < 0.8 ? 0.8 : 1; // on phones the text is taller and the menu closer: rise less
    const drop = (SEED.lift + SEED.fromHead * (1 - show) ** 1.5) * tall; // appears at the heart, falls to rest
    v.set(x * 2, -(y + drop) * 2, 0.5).unproject(cam).sub(cam.position).normalize();
    root.position.copy(cam.position).addScaledVector(v, SEED.depth / v.dot(fwd));
    root.quaternion.copy(cam.quaternion);

    // the seed drops in a touch and swells into place, then breathes
    const fit = Math.min(1, Math.max(0.6, cam.aspect * 1.2)); // smaller on narrow (phone) screens
    const s = SEED.size * fit * (0.4 + 0.6 * smooth(0, 1, show)) * (1 + Math.sin(t * 1.6) * 0.03 * (1 - grow));
    seed.scale.set(s * 0.85, s, s * 0.85);
    seed.position.y = (1 - show) * 0.06;
    seed.rotation.set(0.12, t * 0.25, -0.18);
    seedGlow.value = SEED.line.strength * show * (1 + 0.15 * grow);
    // the light sits round the seed (in the seed's own place, but not its turning or breathing)
    lights.position.copy(seed.position);
    lights.scale.setScalar(fit);
    glow.uTime.value = t;
    glow.uAmount.value = light * show;
    motes.material.uniforms.uScale.value = lily.renderer.getPixelRatio() * SEED.depth; // size in pixels at the seed's depth
    lights.visible = light * show > 0.001;

  };
}
