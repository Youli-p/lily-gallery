import * as THREE from 'three';

// The guiding light, after Noomo's sun: one soft light from above that stays through the whole story. It is wide and
// faint behind the open flower, narrows as reality draws its lines, falls on the seed (seed.js draws it there), opens
// again over the garden, and is what you pass into on the way to Digital Art. Always dim, always the look's own colour.
// Two screen-wide sheets: `back` lies behind everything (the light itself), `veil` in front (closing over the flower
// as you pass into it, so Digital Art can come out of the same light).
const SHAFT = `
  uniform vec3 uColor; uniform float uAmount, uWidth, uLength, uAspect, uTime; varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 shaft() {
    float x = (vUv.x - 0.5) * uAspect, y = 1.0 - vUv.y;                     // y: 0 at the top of the screen
    float w = uWidth * (0.55 + 0.75 * y);                                   // a little wider lower down
    float fall = exp(-pow(x / w, 2.0)) * exp(-pow(y / uLength, 2.0));
    float haze = exp(-(x * x / (0.12 + uWidth * uWidth * 2.0) + y * y * 5.0)) * 0.55;   // where it comes in, a soft haze
    float waver = 0.93 + 0.07 * sin(uTime * 0.35 + x / w * 2.4 + y * 1.5);
    return uColor * (fall * waver + haze) * uAmount;
  }
  float grain() { return (hash(gl_FragCoord.xy) - 0.5) * 0.0009; }          // hides banding in the dark
`;
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, DEPTH, 1.0); }';

export function createLight(lily) {
  const u = { uColor: { value: new THREE.Color() }, uAmount: { value: 0 }, uWidth: { value: 0.3 }, uLength: { value: 0.8 }, uAspect: { value: 1 }, uTime: { value: 0 },
    uVeil: { value: 0 }, uHeart: { value: 0 }, uBase: { value: new THREE.Color('#040408') } };
  const sheet = (depth, order, opts, frag) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, vertexShader: VS.replace('DEPTH', depth), fragmentShader: SHAFT + frag, ...opts }));
    m.frustumCulled = false; m.renderOrder = order; m.visible = false;
    lily.scene.add(m);
    return m;
  };
  const back = sheet('0.99999', -3, { blending: THREE.AdditiveBlending },
    'void main() { gl_FragColor = vec4(max(vec3(0.0), shaft() + grain()), 1.0); }');
  // the veil spreads from the flower's heart outward, with a low glow in the middle that fades as it closes
  const veilSheet = sheet('0.0', 50, { depthTest: false }, `
    uniform float uVeil, uHeart; uniform vec3 uBase;
    void main() {
      float r = length((vUv - 0.5) * vec2(uAspect, 1.0));
      vec3 glow = uColor * uHeart * exp(-r * r * 5.0);
      gl_FragColor = vec4(max(vec3(0.0), uBase + shaft() + glow + grain()), smoothstep(0.0, 1.0, uVeil * 1.9 - r * 0.7));
    }`);
  // and the flower's upper edges catch it
  const rim = new THREE.DirectionalLight(0xffffff, 0);
  rim.position.set(0.4, 6, -2.4);
  lily.scene.add(rim);

  const white = new THREE.Color(1, 1, 1), hue = new THREE.Color();
  // amount, width, length (screen heights): the light; mood: the chapter's glow colour (0–255), which tints it; veil: 0–1; heart: glow in its middle
  return function update(t, { amount, width, length = 0.8, mood, veil, heart }) {
    const m = Math.max(...mood, 1);
    u.uColor.value.copy(lily.lightColor.value).lerp(hue.setRGB(mood[0] / m, mood[1] / m, mood[2] / m), 0.45).lerp(white, 0.15);
    u.uTime.value = t; u.uAmount.value = amount; u.uWidth.value = width; u.uLength.value = length; u.uAspect.value = innerWidth / innerHeight;
    u.uVeil.value = veil; u.uHeart.value = heart;
    back.visible = amount > 0.0005 && veil < 0.999;
    veilSheet.visible = veil > 0.001;
    rim.color.copy(u.uColor.value); rim.intensity = amount * 5;
  };
}
