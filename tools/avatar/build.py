"""Builds the replay's tennis player from MakeHuman's open body model (assets released under CC0). Only needed to change the player.

   python3 tools/avatar/build.py <mpfb2 folder> <makehuman-data folder> public/replay

   mpfb2 folder:           a copy of github.com/makehumancommunity/mpfb2 (body, shapes and bones)
   makehuman-data folder:  the npm package makehuman-data 0.0.2, unpacked (clothes, hair, eyes and their pictures)
   Of mpfb2's shapes it uses macrodetails, head, nose, mouth, chin, cheek, eyes, eyebrows and expression.
   Needs numpy, scipy, pillow and opencv-python.
"""
import base64, gzip, json, sys
from pathlib import Path
import numpy as np
from PIL import Image

MPFB, MHD, OUT = (Path(p) for p in sys.argv[1:4])
DATA = MPFB / 'src/mpfb/data'
PROXY = MHD / 'public/data'

# ---------------------------------------------------------------- the body
def read_obj(path):
    v, vt, faces, group = [], [], {}, 'none'
    for line in open(path):
        p = line.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': group = p[1]
        elif p[0] == 'f': faces.setdefault(group, []).append([[int(x) - 1 for x in c.split('/')[:2]] for c in p[1:]])
    return np.array(v), np.array(vt), faces

base, base_uv, groups = read_obj(DATA / '3dobjs/base.obj')

def target(name, k):
    if not k: return
    if name.startswith('expression/'): name = name.replace('expression/', 'expression/units/caucasian/')
    for line in gzip.open(DATA / 'targets' / (name + '.target.gz'), 'rt'):
        p = line.split()
        if len(p) == 4 and p[0][0] != '#': base[int(p[0])] += k * np.array([float(x) for x in p[1:]])

MUSCLE, WEIGHT = 0.68, 0.44       # 0.5 is average
PROPORTIONS, HEIGHT = 0.75, 0.60
BLEND = dict(caucasian=0.55, asian=0.22, african=0.23)   # MakeHuman's three base shapes, as it names them
# the face: how much of each of MakeHuman's own shapes
FACE = {'nose/nose-trans-forward': 0.4, 'mouth/mouth-trans-backward': 0.35, 'mouth/mouth-scale-horiz-incr': 0.42, 'mouth/mouth-lowerlip-width-incr': 0.3, 'mouth/mouth-upperlip-width-incr': 0.3,
        'mouth/mouth-lowerlip-volume-incr': 0.12, 'mouth/mouth-laugh-lines-out': 0.12, 'nose/nose-scale-depth-incr': 0.3, 'nose/nose-trans-down': 0.2, 'nose/nose-hump-incr': 0.09, 'nose/nose-nostrils-width-incr': 0.12,
        'head/head-scale-depth-decr': 0.2, 'head/head-round': 0.2, 'head/head-scale-vert-decr': 0.1, 'head/head-scale-horiz-incr': 0.12, 'head/head-fat-incr': 0.05,
        'chin/chin-prominent-incr': 0.2, 'chin/chin-triangle': 0.35, 'chin/chin-height-incr': 0.15, 'eyebrows/eyebrows-trans-down': 0.12, 'expression/mouth-corner-puller': 0.28,
        **{f'eyes/{e}-eye-{n}': k for e in 'lr' for n, k in {'trans-down': 0.4, 'height2-incr': 0.34, 'height1-incr': 0.14, 'height3-incr': 0.16, 'scale-incr': 0.22, 'corner2-down': 0.18}.items()},
        **{f'cheek/{e}-cheek-{n}': k for e in 'lr' for n, k in {'volume-incr': 0.15, 'bones-decr': 0.13}.items()}}
def between(x, lo, mid, hi):
    return {mid: 1 - abs(x - 0.5) * 2, (hi if x > 0.5 else lo): abs(x - 0.5) * 2}
mus = between(MUSCLE, 'minmuscle', 'averagemuscle', 'maxmuscle'); wei = between(WEIGHT, 'minweight', 'averageweight', 'maxweight')
for r, k in BLEND.items(): target(f'macrodetails/{r}-male-young', k)
for m, a in mus.items():
    for w, b in wei.items():
        target(f'macrodetails/universal-male-young-{m}-{w}', a * b)
        target(f'macrodetails/proportions/male-young-{m}-{w}-idealproportions', a * b * (PROPORTIONS - 0.5) * 2)
        target(f'macrodetails/height/male-young-{m}-{w}-maxheight', a * b * (HEIGHT - 0.5) * 2)

for name, k in FACE.items(): target(name, k)

def tris(faces):
    out = []
    for f in faces:
        for k in range(1, len(f) - 1): out.append([f[0], f[k], f[k + 1]])
    return np.array(out)                       # n × 3 × (vertex, uv)

# ---------------------------------------------------------------- the skeleton
rig = json.load(open(DATA / 'rigs/standard/rig.game_engine.json'))
weights = json.load(open(DATA / 'rigs/standard/weights.game_engine.json'))['weights']
def joint_(name): return base[sorted({c[0] for f in groups[name] for c in f})].mean(0)
def joint(end):
    cube = end.get('cube_name')
    if cube: return base[sorted({c[0] for f in groups[cube] for c in f})].mean(0)
    if 'vertex_indices' in end: return base[end['vertex_indices']].mean(0)
    if 'vertex_index' in end: return base[end['vertex_index']]
    raise KeyError(end)
order = ['pelvis']
while len(order) < len(rig) - 1:
    order += [b for b in rig if b not in order and rig[b]['parent'] in order]
W = np.zeros((len(base), len(order)))
for i, b in enumerate(order):
    for v, w in weights.get(b, []): W[v, i] = w
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
if __name__ == '__main__': print('bones', len(order), 'height', round(np.ptp(base[:13380, 1]) / 10, 3), 'm; body faces', len(groups['body']))

# ---------------------------------------------------------------- clothes, hair and shoes sit on the body by reference points
def proxy(kind, name):
    d = json.load(open(next(p for p in (PROXY / 'proxies' / kind / name).glob('*.json'))))
    ref, w, off = np.array(d['ref_vIdxs']), np.array(d['weights']), np.array(d['offsets'])
    pos = (base[ref] * w[..., None]).sum(1) + off * np.array(d.get('scale') if isinstance(d.get('scale'), list) else [d.get('scale', 1)] * 3)
    ww = np.clip(w, 0, None); ww /= np.maximum(ww.sum(1, keepdims=True), 1e-9)
    f, faces, i = d['faces'], [], 0
    while i < len(f):
        assert f[i] == 11, f[i]
        faces.append([[f[i + 1 + k], f[i + 6 + k]] for k in range(4)]); i += 10
    uv = np.array(d['uvs'][0]).reshape(-1, 2)
    return pos, uv, tris(faces), (W[ref] * ww[..., None]).sum(1)

def pixels(part, N):
    """where on the part every dot of its picture lies; nan where nothing is"""
    at = np.full((N, N, 3), np.nan, 'f4')
    for t in part.tri:
        P, U = part.pos[t[:, 0]], part.uv[t[:, 1]] * [N, -N] + [0, N]
        lo = np.maximum(np.floor(U.min(0)).astype(int) - 1, 0); hi = np.minimum(np.ceil(U.max(0)).astype(int) + 2, N)
        M = np.c_[U, np.ones(3)].T
        if (hi <= lo).any() or abs(np.linalg.det(M)) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0]) + 0.5, np.arange(lo[1], hi[1]) + 0.5)
        L = np.einsum('ij,jhw->ihw', np.linalg.inv(M), np.stack([X, Y, np.ones_like(X)])); inside = (L > -0.03).all(0)
        at[lo[1]:hi[1], lo[0]:hi[0]][inside] = np.einsum('ihw,ij->hwj', L, P)[inside]
    return at

class Part:
    """positions, uvs, triangles of (vertex, uv) pairs, and bone weights"""
    def __init__(self, name, pos, uv, tri, w): self.name, self.pos, self.uv, self.tri, self.w = name, pos, uv, tri, w
    def keep(self, mask): self.tri = self.tri[mask]; return self
    def normals(self):
        p = self.pos[self.tri[:, :, 0]]; n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); out = np.zeros_like(self.pos)
        for k in range(3): np.add.at(out, self.tri[:, k, 0], n)
        if getattr(self, 'soft', None): out[self.soft[0]:] = self.soft[1]      # locks take the light as the round of the head does
        return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)
    def islands(self):
        """connected pieces, by shared vertices"""
        parent = np.arange(len(self.pos))
        def find(a):
            while parent[a] != a: parent[a] = parent[parent[a]]; a = parent[a]
            return a
        for a, b, c in self.tri[:, :, 0]:
            parent[find(b)] = find(a); parent[find(c)] = find(a)
        return np.array([find(a) for a in self.tri[:, 0, 0]])
    def cut_below(self, y):
        """straight hem: triangles crossing the height y are clipped there"""
        pos, uv, w, tri = list(self.pos), list(self.uv), list(self.w), []
        for t in self.tri:
            above = [pos[c[0]][1] >= y for c in t]
            if all(above): tri.append(t); continue
            if not any(above): continue
            poly = []
            for k in range(3):
                a, b = t[k], t[(k + 1) % 3]
                if above[k]: poly.append(a)
                if above[k] != above[(k + 1) % 3]:
                    s = (y - pos[a[0]][1]) / (pos[b[0]][1] - pos[a[0]][1])
                    pos.append(pos[a[0]] + s * (pos[b[0]] - pos[a[0]])); uv.append(uv[a[1]] + s * (uv[b[1]] - uv[a[1]])); w.append(w[a[0]] + s * (w[b[0]] - w[a[0]]))
                    poly.append(np.array([len(pos) - 1, len(uv) - 1]))
            for k in range(1, len(poly) - 1): tri.append(np.array([poly[0], poly[k], poly[k + 1]]))
        # the cut points of neighbouring triangles are the same points: join them
        self.pos, self.uv, self.w, self.tri = np.array(pos), np.array(uv), np.array(w), np.array(tri)
        key = {}; join = np.arange(len(self.pos))
        for i, p in enumerate(np.round(self.pos, 5)): join[i] = key.setdefault(tuple(p), i)
        self.tri[:, :, 0] = join[self.tri[:, :, 0]]
        return self

# ---------------------------------------------------------------- a fringe, so that the hair does not end in a line
LOCKS = 8                                                               # kinds of locks, painted in a strip below the hair's own picture
def fringe(hair, body):
    """combs the hair: locks from a parting on his left over the top to both sides, and a full fringe swept over the forehead"""
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(5); bar = rng.dirichlet((1, 1, 1), 14); C = np.array([0, 9.72, 0.33]); y = lambda m: m * 10 - 8.19   # metres above the ground to the measure of the model
    skin = np.einsum('tkc,sk->tsc', body.pos[body.tri[:, :, 0]], bar).reshape(-1, 3); skin = skin[(skin[:, 1] > y(1.70)) & (np.linalg.norm(skin - C, axis=1) > 0.6)]; way = skin - C; far = np.linalg.norm(way, axis=1); tree = cKDTree(way / far[:, None])
    # the model's own hair stays below as a dark ground: pressed flat on top and in front, a little fuller at the sides and behind
    d = hair.pos - C; r = np.linalg.norm(d, axis=1); v = d / r[:, None]; s_ = far[tree.query(v)[1]]; flat = np.clip((v[:, 1] - 0.15) / 0.3, 0, 1) + np.clip((v[:, 2] - 0.55) / 0.2, 0, 1) * (v[:, 1] > -0.05); flat = np.clip(flat, 0, 1)
    hair.pos = C + v * (s_ + (r - s_) * (1 - 0.72 * flat) + 0.05 * (1 - flat) * np.clip((hair.pos[:, 1] - y(1.75)) / 0.4, 0, 1))[:, None]
    def on(v, off): v = v / np.linalg.norm(v); return C + v * (np.quantile(far[tree.query(v, 6)[1]], 0.5) + off), v
    def front(a, h):
        """the way from the middle of the head to the skin a degrees from the front and h high"""
        r = np.radians(a); v = np.array([np.sin(r), 0.0, np.cos(r)])
        for _ in range(6): p, _v = on(v, 0); v = np.array([v[0], v[1] + (h - p[1]) / np.linalg.norm(p - C), v[2]]); v /= np.linalg.norm(v)
        return v
    hair.uv = np.c_[hair.uv[:, 0], (hair.uv[:, 1] * 512 + 128) / 640]; n0 = len(hair.pos)
    pos, uv, tri, w, out = list(hair.pos), list(hair.uv), list(hair.tri), list(hair.w), []
    def lock(v0, v1, wide, off, S, bow=0.0, tip=0.012):
        k = int(rng.integers(LOCKS)); x0, x1 = (k * 64 + 3) / 512, (k * 64 + 61) / 512; rows = []; side = np.cross(v0, v1)
        for j in range(S + 1):
            t = j / S; v = v0 * (1 - t) + v1 * t + side * bow * np.sin(np.pi * t); rows.append(on(v, off * np.sin(np.pi * min(1, 0.32 + 0.68 * t)) ** 0.7 + tip) + (t,))
        base_i, base_u = len(pos), len(uv)
        for j, (c, o, t) in enumerate(rows):
            along = rows[min(j + 1, S)][0] - rows[max(j - 1, 0)][0]; across = np.cross(along, o); across /= np.linalg.norm(across); half = wide * (0.6 + 0.4 * np.sin(np.pi * min(1, t * 1.3) * 0.5)) * (1 - 0.45 * max(0, t - 0.6) / 0.4)
            pos.extend([c - across * half, c + across * half]); uv.extend([[x0, (121 - 119 * t) / 640], [x1, (121 - 119 * t) / 640]]); w.extend([W_head()] * 2); out.extend([o - across / np.linalg.norm(across) * 0.35, o + across / np.linalg.norm(across) * 0.35])
        for j in range(S):
            q = [(base_i + 2 * j + e, base_u + 2 * j + e) for e in (0, 1, 3, 2)]; tri.extend([np.array([q[0], q[1], q[2]]), np.array([q[0], q[2], q[3]])])
    part0, part1 = front(27, y(1.868)), np.array([0.16, 0.93, -0.55])      # the parting: from the forehead to the crown
    part = lambda s: part0 * (1 - s) + part1 * s
    # over the top to his right, and down on his left
    for i in range(96):
        s = (i + rng.random()) / 96; a = -60 - 95 * s + 8 * (rng.random() - 0.5); lock(part(s * 0.96) + rng.normal(0, 0.02, 3), front(a, y(1.822 - 0.034 * np.clip((s - 0.35) / 0.4, 0, 1) + 0.014 * rng.random())), 0.13 + 0.06 * rng.random(), 0.15 + 0.06 * rng.random(), 9, bow=0.10 * (1 - s) + 0.03, tip=0.05 * (1 - s) + 0.06 * s)
    for i in range(48):
        s = (i + rng.random()) / 48; a = 58 + 84 * s + 8 * (rng.random() - 0.5); lock(part(s * 0.96) + rng.normal(0, 0.02, 3), front(a, y(1.812 - 0.026 * np.clip((s - 0.35) / 0.4, 0, 1) + 0.014 * rng.random())), 0.13 + 0.06 * rng.random(), 0.13 + 0.06 * rng.random(), 7, bow=-0.06, tip=0.055)
    # the fringe, in three layers
    edge = lambda a: y(1.8065 + 0.0055 * np.clip(a / 40, -1, 0.8) - 0.013 * max(0, abs(a) - 30) / 30); line = lambda a: y(1.876 - 0.03 * (abs(a) / 60) ** 2)
    for layer, n in ((0, 44), (1, 44), (2, 36)):
        for i in range(n):
            a0 = -56 + 112 * (i + rng.random()) / n; side = -1 if a0 < 16 + 32 * rng.random() else 0.5; a1 = np.clip(a0 + side * (13 + 19 * rng.random()) * (1.2 if layer else 1), -68, 64)
            top = line(a0) + 0.06 * layer + 0.05 * rng.random(); low = edge(a1) + 0.13 * rng.random() ** 2 + (0.03 if layer < 2 else 0.12) * rng.random()
            lock(front(a0, top), front(a1, low), 0.10 + 0.05 * rng.random(), 0.09 + 0.045 * layer + 0.02 * rng.random(), 8, bow=0.09 * side, tip=0.024)
    for i in range(26): a0 = 30 + 32 * rng.random(); lock(front(a0 - 4, line(a0) + 0.1 * rng.random()), front(a0 + 7 * rng.random(), y(1.802 - 0.014 * rng.random() - 0.01 * (a0 - 30) / 30)), 0.10 + 0.05 * rng.random(), 0.09 + 0.06 * rng.random(), 8, bow=-0.03, tip=0.024)
    hair.pos, hair.uv, hair.tri, hair.w, hair.soft = np.array(pos), np.array(uv), np.array(tri), np.array(w), (n0, np.array(out))
def W_head():
    w = np.zeros(len(order)); w[order.index('head')] = 1; return w
def strands(im):
    """the hair's picture with a strip of locks below it: closed at the root, single strands at the tip"""
    import cv2
    rng = np.random.default_rng(9); k = 6; c = np.zeros((128 * k, 512 * k, 4), 'f4')
    for n in range(LOCKS):
        for i in range(120):
            a = (n + 0.06 + 0.88 * rng.random()) * 64 * k; tip = (n + 0.5 + 0.62 * (rng.random() - 0.5)) * 64 * k; end = 128 * k * (0.8 + 0.19 * rng.random()); v = 16 + 52 * rng.random() ** 2.2; bend = (rng.random() - 0.5) * 12 * k
            q = [(a + (tip - a) * t ** 2.4 + bend * np.sin(t * 3.1), end * t) for t in np.linspace(0, 1, 26)]
            for (xa, ya), (xb, yb), t in zip(q, q[1:], np.linspace(0, 1, 25)): cv2.line(c, (int(xa * 16), int(ya * 16)), (int(xb * 16), int(yb * 16)), (v, v * 0.95, v * 0.9, 255), max(1, int(round(k * (3.4 * (1 - t) ** 0.55 + 0.4)))), cv2.LINE_AA, 4)
    a = cv2.resize(c[..., 3], (512, 128), interpolation=cv2.INTER_AREA); rgb = cv2.resize(c[..., :3], (512, 128), interpolation=cv2.INTER_AREA) / np.maximum(a[..., None] / 255, 0.05)
    out = np.zeros((640, 512, 4), 'u1'); out[:512] = im; out[492:512, :130] = 0;  out[512:, :, :3] = np.clip(rgb, 0, 255); out[512:, :, 3] = np.clip(a * 1.15, 0, 255); out[out[..., 3] < 12] = [26, 23, 21, 0]; return out

# ---------------------------------------------------------------- shoes painted from scratch: no maker's marks
def paint_shoe(at, old, look):
    import cv2
    N = at.shape[0]; rng = np.random.default_rng(2); on = np.isfinite(at[..., 0]); p = np.nan_to_num(at); p[..., 1] += 8.19
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; u, v = np.meshgrid(np.arange(N), np.arange(N)); smooth = lambda a, b, q: np.clip((q - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((q - a) / (b - a), 0, 1))
    c = np.zeros((N, N, 3), 'f4'); put = lambda m, col: c.__setitem__(slice(None), c * (1 - m[..., None]) + np.array(col[::-1], 'f4') * m[..., None])
    sock = (u > 385 * N / 512) & (v > 428 * N / 512); sole = (v < 145 * N / 512) & on & (u > 120 * N / 512) & (y < 0.4) & (v < (145 + 0 * u))
    upper = on & ~sock & ~sole; mm = (np.sin(x * 95) * np.sin(z * 95 + y * 60) + 1) / 2                                  # the knit
    put(np.ones((N, N)), look['upper']); c *= (0.86 + 0.22 * mm)[..., None]
    toe = smooth(1.75, 1.95, z) * smooth(0.95, 0.5, y); put(toe, look['toe']); heel = smooth(-0.1, -0.3, z); put(heel, look['heel'])
    # a slanted panel at the side, the edge of the sole, and a tab of colour at the heel
    edge = 0.24 + 0.1 * smooth(0.3, -0.5, z) + 0.05 * smooth(1.7, 2.3, z); side = z - 0.75 * (y - edge); panel = smooth(0.52, 0.55, side) * smooth(0.86, 0.83, side) * smooth(0.98, 0.9, y); put(panel, look['panel'])
    line = smooth(0.012, 0.0, abs(y - edge - 0.03)); put(line * 0.6, [20, 20, 22]); put(smooth(edge + 0.012, edge - 0.012, y), look['side']); put(smooth(edge + 0.012, edge - 0.012, y) * smooth(0.15, 0.1, z), look['tab'])
    put(smooth(0.075, 0.055, y), look['under'])
    lace = upper & (u > 205 * N / 512) & (u < 310 * N / 512) & (v > 285 * N / 512) & (v < 388 * N / 512); g = old.astype('f4').mean(2); g = cv2.resize(g, (N, N)); g = np.clip(g / 190, 0, 1.15); mask = cv2.GaussianBlur(lace.astype('f4'), (0, 0), 3) * (y > 0.45); put(mask, look['tongue'])
    bars = np.zeros((N, N), 'f4')
    for k in range(5):
        yy = int((298 + k * 19) * N / 512); cv2.line(bars, (int(206 * N / 512), yy + int(5 * N / 512)), (int(309 * N / 512), yy), 1.0, int(7 * N / 512), cv2.LINE_AA)
    put(bars * mask, look['lace']); c *= (1 - 0.35 * (mask * (1 - bars) * (0.5 + 0.5 * np.sin(v * 0.9)))[..., None] * 0.5)
    collar = smooth(0.86, 0.95, y) * upper; put(collar, look['collar'])
    # soft shade in the hollows, a little dirt
    c *= (1 - 0.3 * smooth(edge + 0.16, edge, y) * smooth(edge - 0.02, edge + 0.02, y))[..., None]; dirt = cv2.GaussianBlur(rng.normal(0, 1, (N, N)).astype('f4'), (0, 0), 7); c *= (1 + 0.55 * dirt)[..., None].clip(0.86, 1.1)
    if True:
        rows = (np.sin(z * 34 + 1.6 * abs(((x * 4.2) % 1) - 0.5) * 6) > 0.1).astype('f4'); s = np.array(look['under'][::-1], 'f4')[None, None] * (0.72 + 0.28 * cv2.GaussianBlur(rows, (0, 0), 0.8))[..., None]; c = np.where(sole[..., None], s, c)
    knit = 0.88 + 0.12 * np.sin(u * 1.3); band = smooth(1.42, 1.44, y); c = np.where(sock[..., None], np.array(look['sock'][::-1], 'f4')[None, None] * (knit * (1 - 0.12 * band))[..., None], c)
    c = np.where((on | (cv2.dilate(on.astype('u1'), np.ones((9, 9), 'u1')) > 0))[..., None], c, np.array(look['upper'][::-1], 'f4')); return np.clip(c + rng.normal(0, 2.2, (N, N, 1)), 0, 255).astype('u1')
SHOES = {
    'shoe': dict(upper=[226, 226, 222], toe=[214, 214, 210], heel=[196, 200, 206], panel=[52, 66, 96], side=[238, 238, 236], tab=[238, 238, 236], under=[120, 128, 138], tongue=[210, 210, 206], lace=[244, 244, 242], collar=[70, 80, 104], sock=[222, 222, 224]),
    'shoe2': dict(upper=[44, 46, 51], toe=[34, 35, 39], heel=[38, 39, 44], panel=[222, 224, 222], side=[226, 227, 222], tab=[190, 226, 38], under=[186, 222, 44], tongue=[30, 31, 35], lace=[120, 123, 128], collar=[24, 25, 28], sock=[26, 27, 31]),
}

# ---------------------------------------------------------------- putting him together
def main():
    from scipy.spatial import cKDTree
    import cv2
    suit = Part('suit', *proxy('clothes', 'male_casualsuit06')); isl = suit.islands(); tops = suit.pos[suit.tri[:, 0, 0]][:, 1]
    kinds = {k: suit.pos[suit.tri[isl == k][:, :, 0].ravel()][:, 1].max() for k in np.unique(isl)}
    shirt_id = max(kinds, key=kinds.get)
    shirt = Part('shirt', suit.pos.copy(), suit.uv, suit.tri[isl == shirt_id], suit.w)
    shorts = Part('shorts', suit.pos.copy(), suit.uv, suit.tri[isl != shirt_id], suit.w)
    knee = joint(rig['calf_l']['head']); hip = joint(rig['thigh_l']['head'])
    hem = knee[1] + 0.62
    shorts.cut_below(hem)
    # tennis shorts hang looser than jeans: widen each leg around its own axis, more toward the hem
    for side in (1, -1):
        leg = (shorts.pos[:, 0] * side > 0.0) & (shorts.pos[:, 1] < 1.35)
        t = np.clip((1.35 - shorts.pos[leg, 1]) / (1.35 - hem), 0, 1); t = t * t * (3 - 2 * t)
        s = (hip[1] - shorts.pos[leg, 1]) / (hip[1] - knee[1]); ax = np.outer(1 - s, hip) + np.outer(s, knee); ax[:, 0] *= side
        d = shorts.pos[leg] - ax; out = d.copy(); out[:, 1] = 0
        grow = np.where(d[:, 0] * side < 0, 0.10, 0.30)          # little room between the thighs
        shorts.pos[leg] += out * (grow * t)[:, None]
    # a T-shirt that hangs: wider from the chest down, and round the arms
    up = shirt.pos; y = (up[:, 1] + 8.19) / 10; mid = np.array([0, 0, 0.05]); body_ = np.abs(up[:, 0]) < 2.35
    t = np.clip((1.46 - y) / 0.3, 0, 1); t = t * t * (3 - 2 * t) * body_
    up[:, 0] *= 1 + 0.12 * t; up[:, 2] = mid[2] + (up[:, 2] - mid[2]) * (1 + 0.13 * t)
    for side in (1, -1):
        a, e = joint(rig['upperarm_l']['head']) * [side, 1, 1], joint(rig['lowerarm_l']['head']) * [side, 1, 1]; way = (e - a) / np.linalg.norm(e - a)
        arm = (up[:, 0] * side > 2.0); s = (up[arm] - a) @ way; ax = a + np.outer(s, way); k = np.clip(s / 1.3, 0, 1); up[arm] = ax + (up[arm] - ax) * (1 + 0.15 * k)[:, None]
    # the waist of the shorts lies close to the body, under the shirt
    y = (shorts.pos[:, 1] + 8.19) / 10; t = np.clip((y - 0.94) / 0.08, 0, 1); shorts.pos[:, 0] *= 1 - 0.07 * t; shorts.pos[:, 2] = 0.05 + (shorts.pos[:, 2] - 0.05) * (1 - 0.09 * t)
    y = (up[:, 1] + 8.19) / 10; t = np.clip((1.12 - y) / 0.12, 0, 1) * (np.abs(up[:, 0]) < 2.35); up[:, 0] *= 1 + 0.05 * t; up[:, 2] = 0.05 + (up[:, 2] - 0.05) * (1 + 0.09 * t)
    shoes = Part('shoes', *proxy('clothes', 'shoes05'))
    # short socks
    shoes.pos[:, 1] *= -1; shoes.cut_below(8.19 - 1.5); shoes.pos[:, 1] *= -1
    hair = Part('hair', *proxy('hair', 'short01')); hair2 = Part('hair2', *proxy('hair', 'short04'))
    brows = Part('brows', *proxy('eyebrows', 'eyebrow008')); lashes = Part('lashes', *proxy('eyelashes', 'Eyelashes01'))
    for side in (1, -1): m = brows.pos[:, 0] * side > 0; c = brows.pos[m].mean(0); brows.pos[m] = c + (brows.pos[m] - c) * [1.0, 1.18, 1.0] - [0, 0.02, 0]
    lashes.keep(lashes.pos[lashes.tri[:, :, 0]][:, :, 1].mean(1) > joint_('joint-l-eye')[1] + 0.005)
    eyes = Part('eyes', *proxy('eyes', 'HighPolyEyes'))
    middle = eyes.uv[eyes.tri[:, :, 1]].mean(1); eyes.keep(np.hypot(middle[:, 0] - 0.934, middle[:, 1] - 0.066) > 0.08)   # the clear lens over the iris would come out black
    body = Part('skin', base[:].copy(), base_uv, tris(groups['body']), W)
    locks = np.array(Image.open(PROXY / 'proxies/hair/short01/textures/short01_diffuse.png').convert('RGBA'))
    fringe(hair, body); locks = strands(locks); shoe_at = pixels(shoes, 512)

    # skin that clothes cover is left out, so it can never poke through
    n = body.normals(); hidden = np.zeros(len(base), bool)
    for c, reach in ((shirt, 0.75), (shorts, 1.3), (shoes, 0.8)):
        p = c.pos[c.tri[:, :, 0]]; e = {}
        for t in c.tri[:, :, 0]:
            for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): e[(min(a, b), max(a, b))] = e.get((min(a, b), max(a, b)), 0) + 1
        rim = c.pos[[k for ab, m in e.items() if m == 1 for k in ab]]
        bar = np.random.default_rng(1).dirichlet((1, 1, 1), 24)
        cloud = np.einsum('tkc,sk->tsc', p, bar).reshape(-1, 3)
        d, i = cKDTree(cloud).query(base); out = ((cloud[i] - base) * n).sum(1)
        far = cKDTree(rim).query(base)[0] > {'shirt': 0.42, 'shorts': 0.75, 'shoes': 0.3}[c.name]
        under = (out > 0.55 * d) | (d < 0.05)                      # straight above the skin, not beside it
        below = base[:, 1] < c.pos[c.tri[:, :, 0].ravel()][:, 1].max() + 0.05   # the chin looks down at the collar, but it shows
        hidden |= (d < reach) & under & far & below
    # the whole foot is in the shoe and the sock
    hidden |= base[:, 1] < shoes.pos[shoes.tri[:, :, 0].ravel()][:, 1].max() - 0.32
    # and everything between the shirt and the shorts
    mid = (base[:, 1] > hip[1] - 1.2) & (base[:, 1] < 5.5) & (np.abs(base[:, 0]) < 1.9); hidden |= mid
    body.keep(~hidden[body.tri[:, :, 0]].all(1))
    used = np.unique(body.tri[:, :, 0]); print('skin triangles', len(body.tri), 'of', len(tris(groups['body'])), '| shirt', len(shirt.tri), 'shorts', len(shorts.tri), 'shoes', len(shoes.tri), 'hair', len(hair.tri), 'eyes', len(eyes.tri))

    ground = min(shoes.pos[shoes.tri[:, :, 0].ravel()][:, 1].min(), base[used, 1].min())
    def metres(p): q = p / 10.0; q[..., 1] -= ground / 10; return q
    parts = [body, eyes, brows, lashes, hair, hair2, shirt, shorts, shoes]
    blob, head = bytearray(), {'bones': [], 'parts': []}
    for b in order:
        parent = rig[b]['parent']
        head['bones'].append({'n': b, 'p': order.index(parent) if parent in order else -1, 'a': metres(joint(rig[b]['head']).copy()).round(5).tolist(), 'b': metres(joint(rig[b]['tail']).copy()).round(5).tolist()})
    def put(a):
        while len(blob) % 4: blob.append(0)
        at = len(blob); blob.extend(a.tobytes()); return [at, a.size]
    for p in parts:
        nrm = p.normals(); pairs, idx = np.unique(p.tri.reshape(-1, 2), axis=0, return_inverse=True); v, t = pairs[:, 0], pairs[:, 1]
        w = p.w[v]; top = np.argsort(-w, 1)[:, :4]; tw = np.take_along_axis(w, top, 1); tw /= tw.sum(1, keepdims=True); q = np.round(tw * 255).astype(int); q[:, 0] += 255 - q.sum(1)
        pos = metres(p.pos[v].copy()); uv = p.uv[t]
        lo, hi = pos.min(0), pos.max(0); scale = (hi - lo).max() / 65535
        print(f'{p.name:7} {len(v):6} vertices {len(idx) // 3:6} triangles  y {lo[1]:.2f} to {hi[1]:.2f}')
        head['parts'].append({'n': p.name, 'lo': lo.tolist(), 's': scale, 'pos': put(np.round((pos - lo) / scale).astype('<u2')), 'nrm': put(np.round(nrm[v] * 127).astype('i1')), 'uv': put(np.round(np.clip(uv, 0, 1) * 65535).astype('<u2')), 'bone': put(top.astype('u1')), 'w': put(q.astype('u1')), 'idx': put(idx.astype('<u2' if len(v) < 65536 else '<u4'))})
    head['height'] = float(np.ptp(base[:13380, 1]) / 10)
    ears = body.pos[(np.abs(body.pos[:, 0]) > 0.6) & (body.pos[:, 1] > 9.2) & (body.pos[:, 1] < 9.75) & (np.abs(body.pos[:, 2]) < 0.8)]; ear = np.array([np.abs(ears[:, 0]).max(), 9.55, ears[np.abs(ears[:, 0]).argmax(), 2]])
    ev = eyes.pos[np.unique(eyes.tri[:, :, 0])]; ev = ev[ev[:, 0] > 0]; head['marks'] = {k: metres(np.array(v, float)).round(4).tolist() for k, v in dict(eye=[ev[:, 0].mean(), ev[:, 1].mean(), ev[:, 2].max()], ear=ear, nose=base[(np.abs(base[:, 0]) < 0.05) & (base[:, 1] > 9.42) & (base[:, 1] < 9.5) & (base[:, 2] > 1.2)][:, :].max(0), mouth=joint_('joint-mouth')).items()}
    head['data'] = base64.b64encode(bytes(blob)).decode()                   # as text, because some hosts serve no binary files
    (OUT / 'player.json').write_text(json.dumps(head, separators=(',', ':'))); print('player.json', (OUT / 'player.json').stat().st_size)

    # ------------------------------------------------------------ pictures
    def tex(path): return cv2.imread(str(PROXY / path), cv2.IMREAD_UNCHANGED)
    skin = tex('skins/young_caucasian_male/textures/young_lightskinned_male_diffuse.png')[:, :, :3]
    # only the skin that shows is kept in the picture: face, arms, hands, lower legs
    H = skin.shape[0]; mask = np.zeros((H, H), 'u1')
    for t in body.tri: cv2.fillConvexPoly(mask, np.round(np.c_[body.uv[t[:, 1]][:, 0] * H, (1 - body.uv[t[:, 1]][:, 1]) * H]).astype(int), 255)
    mask = cv2.dilate(mask, np.ones((9, 9), 'u1')); tone = skin[mask > 0].mean(0)
    skin = np.where(mask[..., None] > 0, skin, tone).astype('u1')
    big = cv2.resize(skin, (1024, 1024), interpolation=cv2.INTER_CUBIC); grain = cv2.GaussianBlur(np.random.default_rng(3).normal(0, 1, (1024, 1024, 1)).astype('f4'), (0, 0), 0.8)
    cv2.imwrite(str(OUT / 'skin.jpg'), np.clip(big + grain[..., None] * 5, 0, 255).astype('u1'), [cv2.IMWRITE_JPEG_QUALITY, 86])
    ao = tex('proxies/clothes/male_casualsuit06/textures/male_casualsuit06_ao.png')[:, :, :3].mean(2)
    ao = np.where(ao < 60, 215, ao)                                        # the black bands lie under the overlap
    ao = cv2.resize(cv2.GaussianBlur(ao.astype('f4'), (0, 0), 1.2), (512, 512))
    cv2.imwrite(str(OUT / 'cloth.jpg'), np.clip(120 + (ao / 255) * 135, 0, 255).astype('u1'), [cv2.IMWRITE_JPEG_QUALITY, 88])
    cv2.imwrite(str(OUT / 'folds.jpg'), tex('proxies/clothes/male_casualsuit06/textures/male_casualsuit06_normal.png')[:, :, :3], [cv2.IMWRITE_JPEG_QUALITY, 88])
    shoe = tex('proxies/clothes/shoes05/textures/shoes05_diffuse.png')[:, :, :3]
    for name, look in SHOES.items(): cv2.imwrite(str(OUT / f'{name}.jpg'), paint_shoe(shoe_at, shoe, look), [cv2.IMWRITE_JPEG_QUALITY, 90])
    Image.fromarray(locks).save(OUT / 'hair.webp', quality=88, method=6, exact=True)
    for name, path in (('hair2', 'proxies/hair/short04/textures/short04_diffuse.png'), ('brow', 'proxies/eyebrows/eyebrow008/textures/eyebrow008.png'), ('lash', 'proxies/eyelashes/Eyelashes01/textures/eyelashes01.png')):
        im = np.array(Image.open(PROXY / path).convert('RGBA'))
        if name == 'brow': im[..., 3] = np.clip(im[..., 3] * 1.3, 0, 255); im[..., :3] = (im[..., :3] * 0.8).astype('u1')
        Image.fromarray(im).save(OUT / f'{name}.webp', quality=88, method=6, exact=True)
    iris = np.array(Image.open(PROXY / 'proxies/eyes/HighPolyEyes/textures/brown_eye.png').convert('RGB').resize((256, 256), Image.LANCZOS)).astype('f4'); g = iris.mean(2, keepdims=True); hue = iris.max(2, keepdims=True) - iris.min(2, keepdims=True)
    k = np.clip((hue / (g + 20) - 0.12) / 0.2, 0, 1); iris = iris * (1 - k) + g * np.array([1.25, 0.72, 0.44]) * k                       # a darker brown
    Image.fromarray(np.clip(iris, 0, 255).astype('u1')).save(OUT / 'eye.jpg', quality=90)
if __name__ == '__main__': main()
