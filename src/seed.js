import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lineDrawn } from './lily.js';

// The seed scene, after Noomo's bird becoming the fur: once the bud has risen straight, it shrinks away and a
// seed takes its place on screen. As you keep scrolling a sprout grows up out of the seed's tip (continuous
// growth): the lily's own leafy stem, drawn in the same glowing line-work as its leaves, revealed from the bottom up.
// Then the seed leaves with the story on the way to Digital Art.
// It is placed in screen space every frame, at the spot where the flower was.

const SEED = {
  url: '/models/seed.glb',  // made with Tripo, shrunk by blender/prepare_seed.mjs (1 unit tall, base at y 0)
  depth: 3.2,               // distance in front of the camera
  size: 0.34,               // seed length
  lift: 0.02,               // where the seed comes to rest, below the flower's spot (screen fraction)
  fromHead: -0.13,          // where it first appears, relative to its rest: up at the heart of the closing bloom
  // the sprout: the lily's leafy stem (same file and line look as the flower's leaves), `height` tall when grown
  sprout: { url: '/models/lily_leaves.glb', fileHeight: 49, height: 0.5, turn: 0.5,
    // a softer outline than the lily's leaves (sharp 1.5, not 2.8), so the thin young stem still catches the glow
    line: { color: 0xd4ccff, strength: 1.0, sharp: 1.5, veins: 2.2 }, fade: [-1000, -999] }, // no fade at the foot: it joins the seed
  glow: 0xb7a6ff,
  tint: 0xc4bbea,            // multiplies the model's own colours, pulling the beige grain into the flower's lilac
};

export function createSeed(lily) {
  const { scene, cam } = lily;
  const root = new THREE.Group();
  root.visible = false;
  root.renderOrder = 3;
  scene.add(root);

  // the seed: the model, centred on its middle. It keeps its own surface detail (normal and roughness maps), tinted
  // into the flower's lilac-silver with the same bright rim, and glows a little as it sprouts
  const seed = new THREE.Group();
  root.add(seed);
  const seedMats = [];
  new GLTFLoader().load(SEED.url, (gltf) => {
    const model = gltf.scene;
    model.position.y = -0.5;
    model.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      m.transparent = true;
      m.color = new THREE.Color(SEED.tint);
      m.emissive = new THREE.Color(SEED.glow);
      m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.4);
          gl_FragColor.rgb += vec3(0.82, 0.78, 1.0) * rim * 0.9 * gl_FragColor.a;`);
      };
      m.emissiveIntensity = 0;
      seedMats.push(m);
    });
    seed.add(model);
  });

  // the sprout: the leafy stem stood on the seed's tip, its foot (where the stem starts) at the origin. It is shown
  // up to `top` (in file units), which rises as it grows.
  const sprout = new THREE.Group();
  root.add(sprout);
  const top = { value: new THREE.Vector2(0, 4) };
  let low = 0; // the file's lowest point (set on load)
  new GLTFLoader().load(SEED.sprout.url, (gltf) => {
    const plant = gltf.scene;
    const foot = new THREE.Vector3(), p = new THREE.Vector3();
    const meshes = [];
    let n = 0;
    low = Infinity;
    plant.traverse((o) => {
      if (!o.isMesh) return;
      o.material = lineDrawn(o.material, { ...SEED.sprout.line, fade: SEED.sprout.fade, top });
      o.renderOrder = 3;
      meshes.push(o);
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) low = Math.min(low, pos.getY(i));
    });
    // the foot of the stem: the middle of the lowest vertices; it goes right on the seed's tip
    for (const o of meshes) {
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) if (pos.getY(i) < low + 0.8) { foot.add(p.fromBufferAttribute(pos, i)); n++; }
    }
    foot.divideScalar(Math.max(1, n));
    plant.position.set(-foot.x, -low, -foot.z);
    const turn = new THREE.Group();
    turn.add(plant);
    turn.scale.setScalar(SEED.sprout.height / SEED.sprout.fileHeight);
    sprout.add(turn);
  });

  const fwd = new THREE.Vector3(), v = new THREE.Vector3();
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // x, y: the flower's spot on screen (offset from the centre, fraction of the viewport, +y down)
  // show: 0–1, the seed appearing; grow: 0–1, the sprout growing
  return function update(t, { x, y, show, grow }) {
    root.visible = show > 0.001;
    if (!root.visible) return;
    cam.updateMatrixWorld();
    cam.getWorldDirection(fwd);
    // the camera's view offset puts the flower at (x, y) from the screen centre, so the seed goes to that spot
    const drop = SEED.lift + SEED.fromHead * (1 - show) ** 1.5; // appears at the heart, falls to rest
    v.set(x * 2, -(y + drop) * 2, 0.5).unproject(cam).sub(cam.position).normalize();
    root.position.copy(cam.position).addScaledVector(v, SEED.depth / v.dot(fwd));
    root.quaternion.copy(cam.quaternion);

    // the seed drops in a touch and swells into place, then breathes
    const fit = Math.min(1, Math.max(0.6, cam.aspect * 1.2)); // smaller on narrow (phone) screens
    const s = SEED.size * fit * (0.4 + 0.6 * smooth(0, 1, show)) * (1 + Math.sin(t * 1.6) * 0.03 * (1 - grow));
    seed.scale.set(s * 0.85, s, s * 0.85);
    seed.position.y = (1 - show) * 0.06;
    seed.rotation.set(0.12, t * 0.25, -0.18);
    for (const m of seedMats) { m.opacity = show; m.emissiveIntensity = 0.12 * grow; }

    // the sprout rises out of the seed's tip: revealed from the bottom up, unfolding a little larger as it goes,
    // and turning slowly so it reads as a plant in the round
    const g = smooth(0.02, 0.9, grow);
    sprout.position.y = seed.position.y + s * 0.47;
    sprout.scale.setScalar(0.65 + 0.35 * g);
    sprout.rotation.set(0, SEED.sprout.turn + t * 0.12, Math.sin(t * 0.6) * 0.03);
    top.value.x = g * SEED.sprout.fileHeight * 1.1 + low;
    sprout.visible = g > 0.001;
  };
}
