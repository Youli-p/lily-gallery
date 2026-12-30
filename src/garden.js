import * as THREE from 'three';

// The garden: what the seed becomes. As the light from its landing (dawn.js) rolls outward, a field of lilies draws
// itself in fine lines, each one lit as the light passes and then settling. It is the footer's lily field (same picture, so nothing extra to download but a small map of the
// order its lines are drawn in: tools/make_garden_order.mjs). It covers the bottom of the screen.
const GARDEN = {
  wide:   { pic: '/assets/lily-field.webp', order: '/assets/lily-field-order.jpg', height: 0.8 },       // height: at least this much of the screen
  narrow: { pic: '/assets/lily-field-sm.webp', order: '/assets/lily-field-sm-order.jpg', height: 0.5 },
  strength: 1.0,  // how bright the finished lines are
  tip: 5.0,       // extra light where the wave is passing
};

export function createGarden(lily, { narrow }) {
  const S = narrow ? GARDEN.narrow : GARDEN.wide;
  const u = {
    tPic: { value: null }, tOrder: { value: null }, uColor: lily.lineColor,
    uDraw: { value: 0 }, uShow: { value: 0 }, uNear: { value: 0 }, uGround: { value: new THREE.Vector2(0.5, 0.2) }, uFrom: { value: new THREE.Vector2(0.5, 0.2) }, uAspect: { value: 1 }, uPic: { value: 2 }, uHeight: { value: S.height },
    uText: { value: new THREE.Vector4(0.5, 0.2, 0.3, 0.1) }, // where the words are (centre, half size), kept quieter so they read
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    // drawn straight onto the screen, at the very back
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.99999, 1.0); }',
    fragmentShader: `
      uniform sampler2D tPic, tOrder; uniform vec3 uColor; uniform vec4 uText;
      uniform vec2 uGround, uFrom; uniform float uDraw, uShow, uAspect, uPic, uHeight, uNear; varying vec2 vUv;
      void main() {
        // fill the width; if that is too low, fill the height and trim the sides (like the footer)
        float tall = max(uAspect / uPic, uHeight);
        vec2 at = (vUv - uGround) / (1.0 + uNear * 1.2) + uFrom; // near: you move in toward the light (nearer lilies pass faster)
        at.x = 0.5 + (at.x - 0.5) / (1.0 + uNear * 1.4 * max(0.0, 0.45 - at.y));
        vec2 p = vec2((at.x - 0.5) * uAspect / (tall * uPic) + 0.5, at.y / tall);
        if (p.y > 1.0 || p.y < 0.0) discard;
        float ink = max(0.0, dot(texture2D(tPic, p).rgb, vec3(0.3333)) - 0.045);
        // the light reaches the near ones first; within that, each plant draws in its own order
        float far = length((at - uFrom) * vec2(uAspect, 1.7)) / (0.5 * uAspect + 0.35);
        float when = min(1.0, far * 0.72 + texture2D(tOrder, p).r * 0.28), now = uDraw * 1.12;
        float drawn = 1.0 - smoothstep(now - 0.07, now, when);
        float tip = drawn * smoothstep(now - 0.42, now - 0.02, when) * (1.0 - smoothstep(0.75, 1.0, uDraw));
        tip *= tip;
        vec2 d = (vUv - uText.xy) / uText.zw;
        float quiet = 1.0 - 0.88 * exp(-dot(d, d) * 0.7);
        float top = 1.0 - smoothstep(0.6, 0.85, p.y);
        gl_FragColor = vec4(uColor * ink * ${GARDEN.strength.toFixed(2)} * (drawn + tip * ${GARDEN.tip.toFixed(2)}) * quiet * top * uShow, 1.0);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = -1;
  lily.scene.add(mesh);

  let asked = false, ready = false;
  // draw: 0–1, how much of the garden is drawn; show: 0–1, fading as a whole; words: the closing line's element; ground: where the light is on screen now, from: where it landed
  function update({ draw, show, words, near = 0, ground, from }) {
    mesh.visible = ready && draw > 0.001 && show > 0.001;
    if (!mesh.visible) return;
    u.uDraw.value = draw; u.uShow.value = show; u.uNear.value = near; u.uGround.value.set(ground.x, ground.y); u.uFrom.value.set(from.x, from.y); u.uAspect.value = innerWidth / innerHeight;
    u.uText.value.set(0.5, 1 - (words.offsetTop + words.offsetHeight / 2) / innerHeight,
      Math.min(0.46, words.offsetHeight * (narrow ? 1.3 : 3.6) / innerWidth), words.offsetHeight * 0.62 / innerHeight);
  }
  // fetched only as the story nears it
  update.load = () => {
    if (asked) return; asked = true;
    const get = (url) => new THREE.TextureLoader().loadAsync(url);
    Promise.all([get(S.pic), get(S.order)]).then(([pic, order]) => {
      u.tPic.value = pic; u.tOrder.value = order; u.uPic.value = pic.image.width / pic.image.height;
      for (const x of [pic, order]) { x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; lily.renderer.initTexture(x); }
      ready = true;
    }).catch((e) => { asked = false; console.warn('garden not loaded', e); });
  };
  return update;
}
