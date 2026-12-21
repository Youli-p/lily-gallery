// Shrink the seed model ("Seed.glb", made with Tripo: 5 million triangles, three 4K textures, 180 MB) into a
// small file for the site's seed scene. The detail of the surface survives in the normal map, so the mesh can be
// simplified hard. Steps: weld seams, simplify to ~1% of the triangles, drop tangents (three.js works without
// them), and shrink the textures to 1024px webp.
// usage: node blender/prepare_seed.mjs <in.glb> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [, , IN, OUT] = process.argv;
const RATIO = 0.008, ERROR = 0.0015; // keep about this share of triangles, within this error (of the model's size)
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(IN);
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('TANGENT', null);
await MeshoptSimplifier.ready;
await doc.transform(
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: RATIO, error: ERROR }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024] }),
  dedup(), prune(),
);
await io.write(OUT, doc);
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives())
  console.log('tris', p.getIndices().getCount() / 3, 'verts', p.getAttribute('POSITION').getCount());
