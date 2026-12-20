"""Build the 'bud' shape key for every part of the lily.

Run inside Blender (lily.blend):  exec(open('/Users/youli/lily-gallery/blender/make_bud.py').read())

Each petal gets its own coordinates: s = distance along the petal from its base, w = across its width,
d = out of its surface. In the bud, s becomes height up a teardrop-shaped bud, w becomes an angle around
the bud (each petal covers its own sector, overlapping its neighbour a little), and d becomes a small
radial offset. Glass petals map onto the outer surface, silver petals onto a smaller one inside, so the
layers cannot cross. Neighbouring petals are shingled: each one's left edge sits slightly inside and its
right edge slightly outside, so overlapping edges stack instead of cutting through each other.
"""
import bpy, math
from mathutils import Vector

# Blender coordinates: the flower faces -Y.
BASE = Vector((-0.03, 0.06, 0.52))          # where petals meet the base tube
AXIS = Vector((0.0, -1.0, 0.1)).normalized()  # direction the bud points

LAYERS = {
    # h: bud height, r: widest radius, base_r: radius at the bottom, overlap: sector overlap, shingle: edge stagger
    'glass':  dict(h=0.50, r=0.135, base_r=0.06, overlap=1.7, shingle=0.02),
    'silver': dict(h=0.44, r=0.095, base_r=0.035, overlap=1.6, shingle=0.012),
}
BUD_START = -0.02   # the bud starts this far behind BASE, so it sits over the base tube's rim
D_KEEP = 0.12       # how much of each petal's own cupping/ruffle survives in the bud
INNER_CUP_SQUEEZE = 0.45   # radial scale of the inner cup in the bud
INNER_CUP_LENGTH = 0.6     # axial scale of the inner cup in the bud
STAMEN_SCALE = 0.35        # stamens shrink toward the centre in the bud

# perpendicular frame around the axis
E1 = AXIS.cross(Vector((0, 0, 1))).normalized()
if E1.length < 1e-6:
    E1 = Vector((1, 0, 0))
E2 = AXIS.cross(E1).normalized()


def profile(t):
    """Bud radius along its height: round at the bottom, swelling, then tapering to a soft point."""
    t = min(max(t, 0.0), 1.0)
    return math.sin(math.pi * (t ** 0.75)) ** 0.9 * (1 - 0.15 * t)


def azimuth(p):
    q = p - BASE
    return math.atan2(q.dot(E2), q.dot(E1))


def to_world(h, phi, r):
    return BASE + AXIS * h + (E1 * math.cos(phi) + E2 * math.sin(phi)) * r


SMOOTH_ITERS = 12   # relaxation passes on each petal's bud shape (removes bumps)
D_CLAMP = 0.04      # cap on how far a vertex may sit off the petal's plane (deep curls are flattened)


def relax(o, pts, iters, k=0.5):
    """Laplacian smoothing of the bud positions: each vertex moves halfway to the average of its neighbours."""
    nbr = [[] for _ in pts]
    for e in o.data.edges:
        a, b = e.vertices
        nbr[a].append(b); nbr[b].append(a)
    pts = [p.copy() for p in pts]
    for _ in range(iters):
        avg = [sum((pts[j] for j in n), Vector()) / len(n) if n else pts[i] for i, n in enumerate(nbr)]
        pts = [p.lerp(a, k) for p, a in zip(pts, avg)]
    return pts


def geodesic(o, verts, hinge):
    """Shortest distance from the base vertex to every vertex, walking along mesh edges (Dijkstra)."""
    import heapq
    adj = [[] for _ in verts]
    for e in o.data.edges:
        a, b = e.vertices
        L = (verts[a] - verts[b]).length
        adj[a].append((b, L)); adj[b].append((a, L))
    start = min(range(len(verts)), key=lambda i: (verts[i] - hinge).length)
    dist = [math.inf] * len(verts)
    dist[start] = 0.0
    pq = [(0.0, start)]
    while pq:
        d, i = heapq.heappop(pq)
        if d > dist[i]:
            continue
        for j, L in adj[i]:
            nd = d + L
            if nd < dist[j]:
                dist[j] = nd
                heapq.heappush(pq, (nd, j))
    far = max(x for x in dist if x < math.inf)
    return [x if x < math.inf else far for x in dist]


def petal_base(verts):
    """The end of the petal where it attaches: of the petal's two farthest-apart ends, the one nearer the flower axis."""
    def axis_dist(p):
        q = p - BASE
        return (q - AXIS * q.dot(AXIS)).length
    c = sum(verts, Vector()) / len(verts)
    a = max(verts, key=lambda v: (v - c).length)
    b = max(verts, key=lambda v: (v - a).length)
    end = a if axis_dist(a) < axis_dist(b) else b
    # the attachment is a little blunt: average the vertices near that end
    near = [v for v in verts if (v - end).length < 0.02]
    return sum(near, Vector()) / len(near)


def petal_frame(verts, hinge):
    tip = max(verts, key=lambda v: (v - hinge).length)
    U = (tip - hinge).normalized()
    # across-petal direction: the spread of the vertices perpendicular to U
    best, V = -1, None
    for k in range(36):
        a = math.pi * k / 36
        cand = (E1 * math.cos(a) + E2 * math.sin(a) + AXIS * 0.0)
        cand = (cand - U * cand.dot(U))
        if cand.length < 1e-6:
            continue
        cand.normalize()
        spread = max(v.dot(cand) for v in verts) - min(v.dot(cand) for v in verts)
        if spread > best:
            best, V = spread, cand
    # orient V counter-clockwise around the axis, N outward
    radial = ((sum(verts, Vector()) / len(verts)) - BASE)
    radial -= AXIS * radial.dot(AXIS)
    if V.dot(AXIS.cross(radial)) < 0:
        V = -V
    N = U.cross(V).normalized()
    if N.dot(radial) < 0:
        N = -N
    return U, V, N


def build():
    objs = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
    for layer in ('glass', 'silver'):
        petals = sorted([o for n, o in objs.items() if n.startswith(layer + '_petal')],
                        key=lambda o: azimuth(o.matrix_world @ (sum((v.co for v in o.data.vertices), Vector()) / len(o.data.vertices))))
        cfg = LAYERS[layer]
        n = len(petals)
        step = 2 * math.pi / n
        # start the even spacing near the petals' real angles so they travel as little as possible
        first = azimuth(petals[0].matrix_world @ (sum((v.co for v in petals[0].data.vertices), Vector()) / len(petals[0].data.vertices)))
        for idx, o in enumerate(petals):
            M = o.matrix_world
            Mi = M.inverted()
            verts = [M @ v.co for v in o.data.vertices]
            hinge = petal_base(verts)
            U, V, N = petal_frame(verts, hinge)
            # s = distance from the base measured along the petal's surface, so curled tips unroll instead of folding over
            geo = geodesic(o, verts, hinge)
            loc = [(geo[i], (v - hinge).dot(V), max(-D_CLAMP, min(D_CLAMP, (v - hinge).dot(N)))) for i, v in enumerate(verts)]
            smax = max(l[0] for l in loc) or 1
            # the petal's width at each height, so narrow parts (the base) still fill their whole sector
            NB = 16
            lo, hi = [9.0] * NB, [-9.0] * NB
            for s, w, d in loc:
                b = min(NB - 1, max(0, int(max(s, 0) / smax * NB)))
                lo[b], hi[b] = min(lo[b], w), max(hi[b], w)
            for b in range(NB):  # fill empty bins from neighbours
                if lo[b] > hi[b]:
                    nb = next((k for k in sorted(range(NB), key=lambda k: abs(k - b)) if lo[k] <= hi[k]), None)
                    lo[b], hi[b] = lo[nb], hi[nb]
            lo = [sum(lo[max(0, b - 1):b + 2]) / len(lo[max(0, b - 1):b + 2]) for b in range(NB)]
            hi = [sum(hi[max(0, b - 1):b + 2]) / len(hi[max(0, b - 1):b + 2]) for b in range(NB)]

            def width_at(t):
                x = min(NB - 1.001, max(0.0, t * NB - 0.5))
                b = int(x); f = x - b
                b2 = min(NB - 1, b + 1)
                return lo[b] * (1 - f) + lo[b2] * f, hi[b] * (1 - f) + hi[b2] * f

            wlo, whi = min(l[1] for l in loc), max(l[1] for l in loc)
            phi_c = first + idx * step
            half = step / 2 * cfg['overlap']
            out = []
            for s, w, d in loc:
                t = max(s, 0) / smax
                a, b = width_at(t)
                wl = 2 * (w - a) / max(b - a, 1e-4) - 1        # across the petal at this height
                wg = 2 * (w - wlo) / max(whi - wlo, 1e-4) - 1  # across the petal overall
                k = min(1, max(0, (t - 0.72) / 0.28)); k = k * k * (3 - 2 * k)
                wn = max(-1, min(1, wl * (1 - k) + wg * k))     # toward the tip use the overall width, so thin tips stay thin
                # narrow the petal toward its tip so it closes into a point
                phi = phi_c + wn * half * (1 - 0.12 * t)
                r = cfg['base_r'] * (1 - t) + cfg['r'] * profile(t)
                r += wn * cfg['shingle'] * (0.4 + profile(t))
                r += d * D_KEEP * min(1, t * 2.5)  # no ruffle at the base, so petals don't fan out there
                out.append(to_world(BUD_START * (1 - t) + cfg['h'] * t, phi, r))
            relaxed = relax(o, out, SMOOTH_ITERS)
            # keep the base end where it is (smoothing would pull it off the base tube); smooth fully from 25% up
            ts = [max(l[0], 0) / smax for l in loc]
            out = [p.lerp(q, min(1, max(0, (t - 0.04) / 0.2))) for p, q, t in zip(out, relaxed, ts)]
            set_bud(o, [Mi @ p for p in out])
        print(layer, 'petals:', [p.name for p in petals])

    for name, fn in (('inner_cup', squeeze(INNER_CUP_SQUEEZE, INNER_CUP_LENGTH)), ('stamens', scale_to_base(STAMEN_SCALE))):
        o = objs.get(name)
        if not o:
            continue
        M, Mi = o.matrix_world, o.matrix_world.inverted()
        set_bud(o, [Mi @ fn(M @ v.co) for v in o.data.vertices])
    base = objs.get('base')
    if base:
        set_bud(base, [v.co.copy() for v in base.data.vertices])


def squeeze(k, axial):
    def f(p):
        q = p - BASE
        h = q.dot(AXIS)
        return BASE + AXIS * h * axial + (q - AXIS * h) * k
    return f


def scale_to_base(k):
    def f(p):
        return BASE + (p - BASE) * k
    return f


def set_bud(o, coords):
    if not o.data.shape_keys:
        o.shape_key_add(name='Basis', from_mix=False)
    kb = o.data.shape_keys.key_blocks.get('bud') or o.shape_key_add(name='bud', from_mix=False)
    for i, c in enumerate(coords):
        kb.data[i].co = c
    kb.value = 1.0


build()
