// Hero artwork wall, inspired by qart.gallery: your artworks float as frames at different depths around the
// name, behind the flower. Far frames are smaller, dimmer and softer. As you scroll they drift up at different
// speeds (near ones faster) and fade out before the story starts.
//
// The frames use the same placeholder art as the gallery tiles (tiles.js). To use real images, give an ART
// entry a third value with the image path, e.g. ['Glass Lily', '3D study', '/art/glass-lily.jpg'] (files go in
// public/art/); the frame then shows that image instead.
import * as THREE from 'three';
import { ART, artGradient } from './tiles.js';

// [x, y, height, depth, aspect, artwork]
//   x, y: position on screen, -1..1 from the centre (+y up); height: fraction of the screen height;
//   depth: distance behind the screen plane (bigger = further, smaller, dimmer); aspect: width / height
const WIDE = [
  [-0.80, 0.50, 0.19, 16, 0.8, 0],
  [-0.56, 0.02, 0.23, 12, 0.75, 1],
  [-0.86, -0.50, 0.14, 22, 1.25, 2],
  [-0.32, 0.70, 0.11, 26, 1.0, 3],
  [0.30, 0.62, 0.14, 20, 0.8, 4],
  [0.64, 0.16, 0.24, 12, 0.8, 5],
  [0.88, 0.66, 0.12, 24, 1.2, 0],
  [0.84, -0.42, 0.17, 16, 0.75, 1],
  [-0.14, 0.30, 0.10, 30, 0.8, 2],   // far, peeking out behind the flower
  [0.60, -0.80, 0.10, 26, 1.3, 3],
];
const NARROW = [ // phones: the name and links fill the bottom, so frames stay in the upper part
  [-0.68, 0.80, 0.10, 16, 0.8, 0],
  [0.66, 0.64, 0.11, 14, 0.8, 1],
  [-0.74, 0.22, 0.08, 22, 0.8, 2],
  [0.76, 0.12, 0.09, 20, 1.0, 3],
  [-0.40, -0.10, 0.07, 26, 1.2, 4],
  [0.46, -0.16, 0.07, 24, 0.8, 5],
  [0.06, 0.92, 0.06, 28, 1.2, 2],
];

function placeholderTexture(i, aspect, softness) {
  const h = 256, w = Math.round(h * aspect);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const { a, b, x, y, angle } = artGradient(i);
  // linear base, then a soft radial highlight (same recipe as the gallery tiles)
  const rad = (angle * Math.PI) / 180;
  const lx = Math.sin(rad) * w / 2, ly = -Math.cos(rad) * h / 2;
  const lin = g.createLinearGradient(w / 2 - lx, h / 2 - ly, w / 2 + lx, h / 2 + ly);
  lin.addColorStop(0, a); lin.addColorStop(1, '#14122a');
  if (softness) g.filter = `blur(${softness}px)`;
  g.fillStyle = lin; g.fillRect(-20, -20, w + 40, h + 40);
  const rg = g.createRadialGradient(w * x / 100, h * y / 100, 0, w * x / 100, h * y / 100, Math.max(w, h) * 0.7);
  rg.addColorStop(0, b); rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(-20, -20, w + 40, h + 40);
  g.filter = 'none';
  // thin light frame edge
  g.strokeStyle = 'rgba(255,255,255,0.22)';
  g.lineWidth = 2;
  g.strokeRect(1, 1, w - 2, h - 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHeroArt(lily, { reduce = false } = {}) {
  const { scene, cam } = lily;
  if (!cam.parent) scene.add(cam); // frames ride with the camera, so they stay laid out on screen
  const group = new THREE.Group();
  cam.add(group);

  const layout = matchMedia('(min-width: 900px)').matches ? WIDE : NARROW;
  const loader = new THREE.TextureLoader();
  const geo = new THREE.PlaneGeometry(1, 1);
  const frames = layout.map(([x, y, h, depth, aspect, art], n) => {
    const far = (depth - 12) / 18; // 0 near … 1 far
    const src = ART[art]?.[2];
    const map = src ? loader.load(src, (t) => { t.colorSpace = THREE.SRGBColorSpace; }) : placeholderTexture(art, aspect, far > 0.5 ? 3 : 0);
    const mat = new THREE.MeshBasicMaterial({
      map, transparent: true, toneMapped: false, depthWrite: false,
      opacity: 0.62 - far * 0.4,               // far frames are dimmer…
      color: new THREE.Color().setScalar(0.85 - far * 0.4), // …and darker
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = -2; // drawn before the petals and the flower's glass
    group.add(mesh);
    return { mesh, x, y, h, depth, aspect, base: mat.opacity, phase: n * 1.7 };
  });

  // place frames from their screen layout (re-run when the window's shape changes)
  function layoutFrames() {
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    for (const f of frames) {
      const halfH = f.depth * tan, halfW = halfH * cam.aspect;
      f.px = f.x * halfW; f.py = f.y * halfH;
      const hh = f.h * 2 * halfH;
      f.mesh.scale.set(hh * f.aspect, hh, 1);
      f.mesh.position.set(f.px, f.py, -f.depth);
    }
  }
  layoutFrames();
  addEventListener('resize', layoutFrames);

  // t: time in seconds; p: how far you've scrolled, in screen heights
  return function update(t, p) {
    const fade = 1 - Math.min(1, Math.max(0, (p - 0.35) / 0.55)); // gone by ~0.9 screens down
    group.visible = fade > 0;
    if (!group.visible) return;
    for (const f of frames) {
      const near = 1 - (f.depth - 12) / 18;
      const bob = reduce ? 0 : Math.sin(t * 0.35 + f.phase) * 0.06 * f.depth / 16;
      const halfH = f.depth * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
      f.mesh.position.y = f.py + bob + p * halfH * (0.6 + near * 0.9); // near frames rise faster: depth
      f.mesh.material.opacity = f.base * fade;
    }
  };
}
