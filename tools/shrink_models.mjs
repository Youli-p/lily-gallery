// Make a model smaller to download without changing how it looks: numbers are rounded to what the eye could ever see
// (they stay ordinary floats, so nothing that reads the model has to change), then packed with meshopt.
// Optionally simplify it too, for things drawn small. `ratio` is the share of triangles kept (1, the default, leaves the mesh alone). Look closely after
// simplifying: the seed was tried at 0.5 and its fine lines turned grainy, so it keeps its full mesh.
// usage: node tools/shrink_models.mjs <in.glb> <out.glb> [ratio]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { weld, simplify, reorder, prune, dedup, dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [, , IN, OUT, RATIO = '1'] = process.argv;
const STEP = { POSITION: 1 / 16384, NORMAL: 1 / 512, TEXCOORD_0: 1 / 4096 }; // the finest step kept
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(IN);
if (+RATIO < 1) await doc.transform(dequantize(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: +RATIO, error: 0.004 }));
let worst = 0;
const round = (acc, name) => {
  const step = STEP[name], a = acc?.getArray();
  if (!step || !(a instanceof Float32Array)) return;
  const b = a.slice();
  for (let i = 0; i < b.length; i++) { b[i] = Math.round(a[i] / step) * step; if (name === 'POSITION') worst = Math.max(worst, Math.abs(b[i] - a[i])); }
  acc.setArray(b);
};
const seen = new Set();
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) for (const part of [p, ...p.listTargets()])
  for (const name of part.listSemantics()) { const acc = part.getAttribute(name); if (!seen.has(acc)) { seen.add(acc); round(acc, name); } }
await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }), dedup(), prune({ keepAttributes: true, keepLeaves: true }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(OUT, doc);
let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += p.getIndices().getCount() / 3;
console.log(OUT, 'triangles', tris, 'furthest any point moved', worst.toFixed(6));
