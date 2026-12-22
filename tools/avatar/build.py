"""Builds the replay's tennis player from MakeHuman's open body model (assets released under CC0). Only needed to change the player.

   python3 tools/avatar/build.py <mpfb2 folder> <makehuman-data folder> public/replay

   mpfb2 folder:           a copy of github.com/makehumancommunity/mpfb2 (body, shapes and bones)
   makehuman-data folder:  the npm package makehuman-data 0.0.2, unpacked (clothes, hair, eyes and their pictures)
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
    for line in gzip.open(DATA / 'targets' / (name + '.target.gz'), 'rt'):
        p = line.split()
        if len(p) == 4 and p[0][0] != '#': base[int(p[0])] += k * np.array([float(x) for x in p[1:]])

MUSCLE, WEIGHT = 0.68, 0.44       # 0.5 is average
PROPORTIONS, HEIGHT = 0.75, 0.60
RACE = dict(caucasian=0.55, asian=0.22, african=0.23)
def between(x, lo, mid, hi):
    return {mid: 1 - abs(x - 0.5) * 2, (hi if x > 0.5 else lo): abs(x - 0.5) * 2}
mus = between(MUSCLE, 'minmuscle', 'averagemuscle', 'maxmuscle'); wei = between(WEIGHT, 'minweight', 'averageweight', 'maxweight')
for r, k in RACE.items(): target(f'macrodetails/{r}-male-young', k)
for m, a in mus.items():
    for w, b in wei.items():
        target(f'macrodetails/universal-male-young-{m}-{w}', a * b)
        target(f'macrodetails/proportions/male-young-{m}-{w}-idealproportions', a * b * (PROPORTIONS - 0.5) * 2)
        target(f'macrodetails/height/male-young-{m}-{w}-maxheight', a * b * (HEIGHT - 0.5) * 2)

def tris(faces):
    out = []
    for f in faces:
        for k in range(1, len(f) - 1): out.append([f[0], f[k], f[k + 1]])
    return np.array(out)                       # n × 3 × (vertex, uv)

# ---------------------------------------------------------------- the skeleton
rig = json.load(open(DATA / 'rigs/standard/rig.game_engine.json'))
weights = json.load(open(DATA / 'rigs/standard/weights.game_engine.json'))['weights']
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

class Part:
    """positions, uvs, triangles of (vertex, uv) pairs, and bone weights"""
    def __init__(self, name, pos, uv, tri, w): self.name, self.pos, self.uv, self.tri, self.w = name, pos, uv, tri, w
    def keep(self, mask): self.tri = self.tri[mask]; return self
    def normals(self):
        p = self.pos[self.tri[:, :, 0]]; n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); out = np.zeros_like(self.pos)
        for k in range(3): np.add.at(out, self.tri[:, k, 0], n)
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
    shoes = Part('shoes', *proxy('clothes', 'shoes05'))
    hair = Part('hair', *proxy('hair', 'short01'))
    brows = Part('brows', *proxy('eyebrows', 'eyebrow010')); lashes = Part('lashes', *proxy('eyelashes', 'Eyelashes01'))
    eyes = Part('eyes', *proxy('eyes', 'HighPolyEyes'))
    middle = eyes.uv[eyes.tri[:, :, 1]].mean(1); eyes.keep(np.hypot(middle[:, 0] - 0.934, middle[:, 1] - 0.066) > 0.08)   # the clear lens over the iris would come out black
    body = Part('skin', base[:].copy(), base_uv, tris(groups['body']), W)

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
    parts = [body, eyes, brows, lashes, hair, shirt, shorts, shoes]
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
    cv2.imwrite(str(OUT / 'shoe.jpg'), shoe, [cv2.IMWRITE_JPEG_QUALITY, 90])
    for name, path in (('hair', 'proxies/hair/short01/textures/short01_diffuse.png'), ('brow', 'proxies/eyebrows/eyebrow010/textures/eyebrow010.png'), ('lash', 'proxies/eyelashes/Eyelashes01/textures/eyelashes01.png')):
        im = Image.open(PROXY / path).convert('RGBA'); im.save(OUT / f'{name}.webp', quality=88, method=6, exact=True)
    Image.open(PROXY / 'proxies/eyes/HighPolyEyes/textures/brown_eye.png').convert('RGB').resize((256, 256), Image.LANCZOS).save(OUT / 'eye.jpg', quality=90)
if __name__ == '__main__': main()
