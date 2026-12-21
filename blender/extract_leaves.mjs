// Cut the stem and leaves out of a whole-lily model ("lily flower 3d model (1).glb", made with Tripo) for the site.
// The model is one piece 0–100 units tall; below y≈44 it's only stem and leaves, and up to y≈49 the top leaf still
// reaches, next to the stem, while the flower's petal tips droop down to that height further out. So we keep a
// triangle if it's below LOW, or below HIGH and close to the stem. Only the normal map is kept (it holds the veins,
// which the site's line-drawn look picks up), shrunk to 1024px.
// usage: node blender/extract_leaves.mjs <in.glb> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, textureCompress, compactPrimitive } from '@gltf-transform/functions';
import sharp from 'sharp';
const [, , IN, OUT] = process.argv;
const LOW = 44, HIGH = 49, NEAR = 14; // heights, and how close to the stem (x, z) the top part must be
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(IN);
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const pos = prim.getAttribute('POSITION').getArray(), ind = prim.getIndices();
const idx = ind.getArray();
// the stem's axis: average x, z of vertices between y 36 and 42 (only the stem is there)
let sx = 0, sz = 0, sn = 0;
for (let i = 0; i < pos.length; i += 3) if (pos[i + 1] > 36 && pos[i + 1] < 42 && Math.hypot(pos[i], pos[i + 2]) < 8) { sx += pos[i]; sz += pos[i + 2]; sn++; }
sx /= sn; sz /= sn;
const ok = (v) => { const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
  return y < LOW || (y < HIGH && Math.hypot(x - sx, z - sz) < NEAR); };
const out = [];
for (let i = 0; i < idx.length; i += 3) if (ok(idx[i]) && ok(idx[i + 1]) && ok(idx[i + 2])) out.push(idx[i], idx[i + 1], idx[i + 2]);
ind.setArray(new Uint32Array(out));
compactPrimitive(prim); // drop the vertices no longer used
const mat = prim.getMaterial();
mat.setBaseColorTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null);
for (const e of mat.listExtensions?.() ?? []) e.dispose?.();
await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, resize: [1024, 1024], targetFormat: 'webp', quality: 85 }));
for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName !== 'EXT_texture_webp') ext.dispose();
await io.write(OUT, doc);
// report the stem's top, for placing it under the flower on the site
let tx = 0, tz = 0, tn = 0, ymax = 0;
const P = prim.getAttribute('POSITION').getArray();
for (let i = 0; i < P.length; i += 3) { ymax = Math.max(ymax, P[i + 1]); if (P[i + 1] > 40 && P[i + 1] < 43 && Math.hypot(P[i] - sx, P[i + 2] - sz) < 4) { tx += P[i]; tz += P[i + 2]; tn++; } }
console.log('tris', out.length / 3, 'stem axis', sx.toFixed(2), sz.toFixed(2), 'stem near top', (tx / tn).toFixed(2), (tz / tn).toFixed(2), 'top y', ymax.toFixed(1));
