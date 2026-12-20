"""Measure clipping in the bud: count non-glass vertices that sit outside (or touching) the glass shell.

Run inside Blender after make_bud.py:  exec(open('/Users/youli/lily-gallery/blender/check_bud.py').read())
"""
import bpy, math, collections
from mathutils import Vector

BASE = Vector((-0.03, 0.06, 0.52))
AXIS = Vector((0.0, -1.0, 0.1)).normalized()
E1 = AXIS.cross(Vector((0, 0, 1))).normalized()
E2 = AXIS.cross(E1).normalized()
NB_H, NB_A, MARGIN = 40, 72, 0.002


def cyl(p):
    q = p - BASE
    h = q.dot(AXIS)
    r = q - AXIS * h
    return h, math.atan2(r.dot(E2), r.dot(E1)), r.length


def key(h, a):
    return int(h / 0.55 * NB_H), int((a + math.pi) / (2 * math.pi) * NB_A) % NB_A


def bud_points(o):
    M = o.matrix_world
    return [M @ d.co for d in o.data.shape_keys.key_blocks['bud'].data]


glass_min = {}
for o in bpy.data.objects:
    if o.name.startswith('glass_petal'):
        for p in bud_points(o):
            h, a, r = cyl(p)
            k = key(h, a)
            glass_min[k] = min(glass_min.get(k, 9), r)

total = 0
for o in sorted(bpy.data.objects, key=lambda o: o.name):
    if o.type != 'MESH' or o.name.startswith('glass') or o.name == 'base':
        continue
    hits = []
    for p in bud_points(o):
        h, a, r = cyl(p)
        g = glass_min.get(key(h, a))
        if g is not None and r > g - MARGIN:
            hits.append(round(h, 2))
    total += len(hits)
    if hits:
        print(f'{o.name}: {len(hits)} of {len(o.data.vertices)} at heights {collections.Counter(hits).most_common(5)}')
print('total outside/touching glass:', total)
