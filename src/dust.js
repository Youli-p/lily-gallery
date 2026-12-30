import * as THREE from 'three';

// The flower dissolving into countless points of light: points sampled over the flower's surface, which drift
// outward and upward as `dust` goes 0 → 1; half of them fade, the rest are drawn together into the seed (`target`). They live inside the flower group, so they keep its pose.
const DUST = { count: 3000, spread: 1.1, rise: 0.45, size: 0.05, color: 0xe4dcff };

export function createDust(flower) {
  let points = null, mat = null;
  function build() {
    flower.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(flower.matrixWorld).invert();
    const src = [];
    flower.traverse((o) => { if (o.isMesh && o.geometry?.attributes.position) src.push(o); });
    const total = src.reduce((n, o) => n + o.geometry.attributes.position.count, 0);
    const pos = new Float32Array(DUST.count * 3), dir = new Float32Array(DUST.count * 3), seed = new Float32Array(DUST.count);
    const v = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < DUST.count; i++) {
      let k = Math.floor(Math.random() * total), o = src[0];
      for (const m of src) { const n = m.geometry.attributes.position.count; if (k < n) { o = m; break; } k -= n; }
      v.fromBufferAttribute(o.geometry.attributes.position, k).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
      pos.set([v.x, v.y, v.z], i * 3); c.add(v);
    }
    c.divideScalar(DUST.count);
    for (let i = 0; i < DUST.count; i++) {
      v.fromArray(pos, i * 3).sub(c).normalize().multiplyScalar(0.6)
        .add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)).normalize();
      dir.set([v.x, v.y, v.z], i * 3); seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('dir', new THREE.BufferAttribute(dir, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { dust: { value: 0 }, time: { value: 0 }, color: { value: new THREE.Color(DUST.color) },
        spread: { value: DUST.spread }, rise: { value: DUST.rise }, size: { value: DUST.size },
        target: { value: new THREE.Vector3() } },
      vertexShader: `attribute vec3 dir; attribute float seed; uniform float dust, time, spread, rise, size; uniform vec3 target;
        varying float vA;
        void main(){
          float d = clamp(dust * (0.75 + 0.5 * seed), 0.0, 1.0);    // each point leaves at its own pace
          vec3 p = position + dir * spread * pow(d, 0.8) * (0.4 + seed);
          p.y += rise * d * d;
          p += 0.04 * d * vec3(sin(time * 1.3 + seed * 40.0), cos(time * 1.1 + seed * 30.0), sin(time + seed * 20.0));
          // half of them turn inward, slowly circling, and condense where the seed appears
          float keep = step(0.5, fract(seed * 7.31));
          float g = keep * smoothstep(0.4, 0.97, dust - 0.12 * (fract(seed * 3.7) - 0.5));
          float turn = g * 1.4, c = cos(turn), s = sin(turn);
          p.xz = mat2(c, s, -s, c) * p.xz;
          p = mix(p, target, g) + dir * vec3(0.05, 0.15, 0.05) * g * fract(seed * 13.7);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = size * (0.5 + seed) * mix(1.0, 0.4, g) * 600.0 / -mv.z;
          float gone = mix(1.0 - smoothstep(0.45, 1.0, d), 0.75 * (1.0 - smoothstep(0.86, 1.0, g)), keep);
          vA = smoothstep(0.0, 0.25, dust) * gone * 1.5 * (0.6 + 0.4 * sin(time * 3.0 + seed * 60.0));
        }`,
      fragmentShader: `uniform vec3 color; varying float vA;
        void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard;
          gl_FragColor = vec4(color * pow(1.0 - r * 2.0, 2.0) * vA, 1.0); }`,
    });
    points = new THREE.Points(g, mat);
    points.renderOrder = 4; points.frustumCulled = false;
    flower.add(points);
  }
  // dust 0–1; the flower's own parts give way as the light takes over (`solid`: show them anyway, as when it grows back)
  return function update(t, dust, solid = dust < 0.62, target = null) {
    if (dust > 0.001 && !points) build();
    if (!points) { for (const ch of flower.children) ch.visible = solid; return; }
    points.visible = dust > 0.001 && dust < 0.999;
    mat.uniforms.dust.value = dust; mat.uniforms.time.value = t;
    if (target) flower.worldToLocal(mat.uniforms.target.value.copy(target));
    for (const ch of flower.children) if (ch !== points) ch.visible = solid;
  };
}
