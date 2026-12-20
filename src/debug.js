import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

// ?debug view: orbit around the lily, each part in its own colour with a label,
// a bloom slider and toggles for glass material / labels / pivot markers.
export function startDebug(lily) {
  document.body.classList.add('debug', 'ready');
  const { scene, cam, renderer, parts, state } = lily;
  cam.position.set(0, 0.5, 7);
  const controls = new OrbitControls(cam, renderer.domElement);
  controls.target.set(0, 0, 0);

  const labels = new CSS2DRenderer();
  labels.setSize(innerWidth, innerHeight);
  Object.assign(labels.domElement.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 5 });
  document.body.append(labels.domElement);
  scene.add(new THREE.AxesHelper(2.5));

  const panel = document.createElement('div');
  panel.id = 'dbg';
  panel.innerHTML = `
    <div>bloom <span id="bv">0</span></div><input id="bloom" type="range" min="0" max="1" step="0.01" value="${state.bloom}">
    <label><input id="glass" type="checkbox"> glass material</label><br>
    <label><input id="lab" type="checkbox" checked> labels</label>
    <label><input id="piv" type="checkbox" checked> pivots</label>
    <pre id="info" style="white-space:pre-wrap;margin:8px 0 0"></pre>`;
  document.body.append(panel);

  lily.ready.then(() => {
    const flat = parts.map((p, i) => new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(i / parts.length, 0.7, 0.55), side: THREE.DoubleSide, roughness: 0.6,
    }));
    const markers = [];
    parts.forEach((p, i) => {
      p.mesh.material = flat[i];
      const el = document.createElement('div');
      el.textContent = i + (p.role ? ' ' + p.role : '');
      Object.assign(el.style, { font: '11px ui-monospace,monospace', color: '#fff', background: 'rgba(0,0,0,.6)', padding: '1px 4px', borderRadius: '3px' });
      const lab = new CSS2DObject(el);
      lab.position.copy(p.center);
      p.mesh.add(lab);
      const mk = new THREE.Mesh(new THREE.SphereGeometry(0.012), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
      mk.renderOrder = 99;
      p.pivot.add(mk);
      markers.push(mk);
    });
    const $ = (id) => panel.querySelector('#' + id);
    $('bloom').oninput = (e) => { state.bloom = +e.target.value; $('bv').textContent = state.bloom.toFixed(2); };
    $('glass').onchange = (e) => parts.forEach((p, i) => { p.mesh.material = e.target.checked ? p.glassMat || flat[i] : flat[i]; });
    $('lab').onchange = (e) => { labels.domElement.style.display = e.target.checked ? '' : 'none'; };
    $('piv').onchange = (e) => markers.forEach((m) => (m.visible = e.target.checked));
    $('info').textContent = parts.map((p) => `${p.i} ${p.role || ''} f${(p.fold||0).toFixed(2)} c(${p.center.toArray().map((v) => v.toFixed(2)).join(',')})`).join('\n');
    window.lily = lily;
  });

  addEventListener('resize', () => labels.setSize(innerWidth, innerHeight));
  const clock = new THREE.Clock();
  (function frame() {
    lily.update?.(clock.getElapsedTime());
    controls.update();
    renderer.render(scene, cam);
    labels.render(scene, cam);
    requestAnimationFrame(frame);
  })();
}
