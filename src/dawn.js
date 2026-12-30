import * as THREE from 'three';

// The seed becoming the garden, after Noomo's light: the seed fills with light and falls; where it lands the light opens
// softly, like sun through mist, and rolls outward (garden.js draws the lilies as it passes them), leaving a low
// dawn behind the flowers and a little pollen in the air. All in the look's own colours, so it changes with Retune.
const DAWN = {
  strength: { core: 0.8, trail: 0.1, flash: 0.29, mist: 0.3, ring: 0.1, glow: 0.17 },
  pollen: { wide: 90, narrow: 45, size: 5, strength: 0.5 },
};
const S = Object.fromEntries(Object.entries(DAWN.strength).map(([k, v]) => [k, v.toFixed(3)]));

export function createDawn(lily, { narrow }) {
  const u = {
    uSeed: { value: new THREE.Vector2(0.5, 0.7) }, uFrom: { value: 0.7 }, uGround: { value: new THREE.Vector2(0.5, 0.2) },
    uCore: { value: 0 }, uTrail: { value: 0 }, uFlash: { value: 0 }, uWave: { value: 0 }, uGlow: { value: 0 },
    uAspect: { value: 1 }, uTime: { value: 0 }, uShow: { value: 1 }, uPx: { value: 1 },
    uLight: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() },
  };
  const additive = { uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending };
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...additive,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform vec2 uSeed, uGround; uniform vec3 uLight, uEdge;
      uniform float uFrom, uCore, uTrail, uFlash, uWave, uGlow, uAspect, uTime, uShow; varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float cloud(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 19.0) * 0.15; }
      void main() {
        vec2 s = (vUv - uSeed) * vec2(uAspect, 1.0), g = (vUv - uGround) * vec2(uAspect, 1.0);
        vec3 c = vec3(0.0);
        // the light inside the seed, and the thread it leaves as it falls
        float rs = length(s);
        c += uLight * uCore * (exp(-rs * rs * 900.0) * 0.6 + exp(-rs * 13.0) * 0.3) * ${S.core};
        float up = clamp((vUv.y - uSeed.y) / max(0.001, uFrom - uSeed.y), 0.0, 1.0);
        c += uLight * uTrail * exp(-s.x * s.x * 90000.0 * 0.12) * smoothstep(0.0, 0.02, vUv.y - uSeed.y) * pow(1.0 - up, 1.5) * ${S.trail};
        // landing: light opens from the ground, its edge breaking faintly into colour
        float open = 0.3 + 0.7 * uWave, r = length(g * vec2(0.62, 1.25)) * clamp(0.75 / uAspect, 1.0, 1.7); // (tighter on tall screens)
        c += mix(uLight, uEdge, smoothstep(0.05, 0.5, r)) * uFlash * (exp(-r * 4.2 / open) + 0.35 * exp(-r * 1.6)) * ${S.flash};
        c += mix(vec3(1.0), uLight, 0.3) * uFlash * exp(-r * r * 45.0) * 0.45;                    // white where it fell
        // and mist takes the light: a wide, round softness above the ground, uneven and slowly drifting, never in beams
        vec2 q = g * vec2(0.75, 1.0) - vec2(0.0, 0.1);
        float body = exp(-dot(q, q) / (0.06 + 0.3 * open)), air = cloud(g * vec2(1.5, 2.2) + vec2(uTime * 0.02, -uTime * 0.03 - uWave * 0.5));
        c += mix(uLight, uEdge, 0.4) * body * (0.35 + 0.95 * air) * (uFlash + uGlow * 0.14) * ${S.mist};
        // the wave rolling over the ground (a circle seen low down, so a flat ellipse), only below the horizon line
        float e = length(g * vec2(1.0, 3.6)), front = uWave * (0.35 + uAspect * 0.62);
        float rw = (e - front) / (0.09 + 0.16 * uWave), ring = exp(-rw * rw) * smoothstep(0.05, -0.03, g.y);
        c += mix(uLight, uEdge, 0.5) * ring * smoothstep(0.0, 0.08, uWave) * pow(max(0.0, 1.0 - uWave), 1.2) * ${S.ring};
        // what stays: a low dawn behind the lilies
        float dy = (g.y - 0.05) * (g.y > 0.05 ? 3.6 : 6.0), d = exp(-(g.x * g.x * 1.5 + dy * dy));
        c += mix(uLight, uEdge, 0.4) * d * uGlow * (0.96 + 0.04 * sin(uTime * 0.4)) * ${S.glow};
        c += (hash(gl_FragCoord.xy) - 0.5) * 0.0012;
        gl_FragColor = vec4(max(vec3(0.0), c) * uShow, 1.0);
      }`,
  }));

  // pollen, let go by the lilies as the light passes them, drifting up
  const P = DAWN.pollen, n = narrow ? P.narrow : P.wide, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) pos.set([Math.random() * 2 - 1, Math.random(), Math.random()], i * 3); // across, height, its own number
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pollen = new THREE.Points(geo, new THREE.ShaderMaterial({ ...additive,
    vertexShader: `
      uniform float uTime, uWave, uPx; uniform vec2 uGround; varying float vA;
      void main() {
        float k = position.z, y = fract(position.y + uTime * 0.012 * (0.5 + k));
        float born = smoothstep(abs(position.x - (uGround.x * 2.0 - 1.0)) * 0.85, abs(position.x) * 0.85 + 0.15, uWave);
        gl_Position = vec4(position.x + sin(uTime * 0.25 + k * 40.0) * 0.012, y * 1.15 - 0.95, 0.0, 1.0);
        gl_PointSize = ${P.size.toFixed(1)} * (0.5 + k) * uPx;
        vA = born * smoothstep(0.0, 0.15, y) * (1.0 - smoothstep(0.45, 1.0, y)) * (0.5 + 0.5 * sin(uTime * (0.5 + k) + k * 50.0));
      }`,
    fragmentShader: `
      uniform vec3 uLight; uniform float uShow; varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uLight * exp(-d * d * 4.0) * vA * uShow * ${P.strength.toFixed(3)}, 1.0); }`,
  }));
  for (const [m, order] of [[sheet, 51], [pollen, 52]]) /* over the veil (light.js), so the light never dips as it closes */ { m.frustumCulled = false; m.visible = false; m.renderOrder = order; lily.scene.add(m); }

  const pink = new THREE.Color('#f3c6d8'), white = new THREE.Color(1, 1, 1);
  // seed, ground: spots on screen (0–1, up); from: the height the seed fell from; core, trail, flash, wave, glow, show: 0–1
  return function update(t, { seed, from, ground, core, trail, flash, wave, glow, show }) {
    sheet.visible = show > 0.001 && core + trail + flash + glow > 0.001;
    pollen.visible = show > 0.001 && wave > 0.001;
    if (!sheet.visible && !pollen.visible) return;
    u.uSeed.value.set(seed.x, seed.y); u.uFrom.value = from; u.uGround.value.set(ground.x, ground.y);
    u.uCore.value = core; u.uTrail.value = trail; u.uFlash.value = flash; u.uWave.value = wave; u.uGlow.value = glow;
    u.uShow.value = show; u.uTime.value = t; u.uAspect.value = innerWidth / innerHeight; u.uPx.value = lily.renderer.getPixelRatio();
    u.uLight.value.copy(lily.lightColor.value).lerp(lily.lineColor.value, 0.5).lerp(white, 0.12);
    u.uEdge.value.copy(lily.lightColor.value).lerp(pink, 0.3);
  };
}
