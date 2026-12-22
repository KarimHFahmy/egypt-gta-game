#!/usr/bin/env python3
"""Builds the game's people from the MakeHuman project's CC0 assets (base mesh, shape targets, clothes, hair, skins).

  python3 -I build.py <makehuman data dir> <mpfb rigs dir> <work dir>   ->  raw.json, raw.bin, atlas.png, normal.png
  node pack.mjs <work dir> <game assets dir>                           ->  people.js, people-*.webp

Robes, headscarves, caps and beards are not in the asset set: they are generated here around each body.
"""
import sys, json, os, re
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from skimage.measure import marching_cubes

D, RIGS, OUT = sys.argv[1] + '/', sys.argv[2] + '/', sys.argv[3] + '/'
os.makedirs(OUT, exist_ok=True)
S = 0.1  # MakeHuman works in decimetres
rng = np.random.default_rng(7)

# ---------- source data ----------
base = np.load(D + '3dobjs/base.npz')
BC = base['coord'].astype(np.float64); NV = len(BC)
T = np.load(D + 'targets.npz')
raw = base['fgstr'].tobytes(); ix = list(base['fgidx']) + [len(raw)]
GN = [raw[ix[i]:ix[i + 1]].decode() for i in range(len(ix) - 1)]
BODYF = base['group'] == GN.index('body')
FV, FT, UV = base['fvert'][BODYF].astype(int), base['fuvs'][BODYF].astype(int), base['texco'].astype(np.float64)
_T = {}
def target(name):
    p = os.getpid()  # each worker needs its own handle on the archive
    if p not in _T: _T[p] = np.load(D + 'targets.npz')
    T = _T[p]; k = 'targets/' + name
    if k + '.index' not in T.files: raise KeyError(name)
    d = np.zeros((NV, 3)); d[T[k + '.index']] = T[k + '.vector'] * 0.001; return d

def human(g, age, muscle, weight, race, height=0.0, cup=0.0, extra={}):
    """g: male|female, age 0 (25 years) .. 1 (90 years), muscle and weight -1..1"""
    v = BC.copy(); ages = {'young': 1 - age, 'old': age}
    mus = {'averagemuscle': 1 - abs(muscle), 'maxmuscle' if muscle > 0 else 'minmuscle': abs(muscle)}
    wei = {'averageweight': 1 - abs(weight), 'maxweight' if weight > 0 else 'minweight': abs(weight)}
    for a, wa in ages.items():
        if wa <= 0: continue
        for r, wr in race.items(): v += wa * wr * target(f'macrodetails/{r}-{g}-{a}')
        for m, wm in mus.items():
            for w, ww in wei.items():
                k = wa * wm * ww
                if k <= 0: continue
                v += k * target(f'macrodetails/universal-{g}-{a}-{m}-{w}')
                v += k * 0.55 * target(f'macrodetails/proportions/{g}-{a}-{m}-{w}-idealproportions')
                if height: v += k * abs(height) * target(f'macrodetails/height/{g}-{a}-{m}-{w}-{"max" if height > 0 else "min"}height')
                if g == 'female':
                    try: v += k * target(f'breast/{g}-{a}-{m}-{w}-averagecup-averagefirmness') * (1 + cup)
                    except KeyError: pass
    for n, k in extra.items():
        if '*' in n: v += k * (target(n.replace('*', 'l')) + target(n.replace('*', 'r')))
        else: v += k * target(n)
    return v

# ---------- skeleton: MakeHuman's game rig, folded down to the game's 18 bones plus jaw, upper lids and both eyes ----------
rig = json.load(open(D + 'rigs/game_engine.mhskel')); RB, RJ = rig['bones'], rig['joints']
W53 = json.load(open(RIGS + 'weights.game_engine.json'))['weights']; WD = json.load(open(RIGS + 'weights.default.json'))['weights']
RN = list(RB); RI = {n: i for i, n in enumerate(RN)}
Wm = np.zeros((NV, len(RN)))
for n, l in W53.items():
    for i, w in l: Wm[i, RI[n]] += w
Wm /= Wm.sum(1, keepdims=True)
NB = 22
MAP = {'Root': {1: 1}, 'pelvis': {1: 1}, 'spine_01': {1: .35, 2: .65}, 'spine_02': {2: .7, 3: .3}, 'spine_03': {3: 1}, 'neck_01': {4: 1}, 'head': {5: 1}}
for s, k in (('l', 0), ('r', 3)):
    MAP['clavicle_' + s] = {3: 1}; MAP['upperarm_' + s] = {6 + k: 1}; MAP['lowerarm_' + s] = {7 + k: 1}; MAP['thigh_' + s] = {12 + k: 1}
    MAP['calf_' + s] = {13 + k: 1}; MAP['foot_' + s] = {14 + k: 1}; MAP['ball_' + s] = {14 + k: 1}
    for f in ('hand', 'thumb_01', 'thumb_02', 'thumb_03', 'index_01', 'index_02', 'index_03', 'middle_01', 'middle_02', 'middle_03', 'ring_01', 'ring_02', 'ring_03', 'pinky_01', 'pinky_02', 'pinky_03'): MAP[f'{f}_{s}'] = {8 + k: 1}
Wg = np.zeros((NV, NB))
for n, m in MAP.items():
    for b, k in m.items(): Wg[:, b] += Wm[:, RI[n]] * k
def dw(names):
    a = np.zeros(NV)
    for n in names:
        for i, w in WD.get(n, []): a[i] += w
    return np.clip(a, 0, 1)
jaw = dw(['jaw', 'oris01', 'oris02', 'oris06.L', 'oris06.R', 'oris07.L', 'oris07.R', 'special04'] + [n for n in WD if n.startswith('tongue')])
lid = dw(['orbicularis03.L', 'orbicularis03.R'])
f = np.minimum(jaw, 1); Wg[:, 18] = Wg[:, 5] * f; Wg[:, 5] *= 1 - f
f = np.minimum(lid, 1); Wg[:, 19] = Wg[:, 5] * f; Wg[:, 5] *= 1 - f
for a, b, k in ((14598, 14670, 20), (14670, 14742, 21)): Wg[a:b] = 0; Wg[a:b, k] = 1

def rotTo(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def rotAx(ax, t):
    ax = ax / np.linalg.norm(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
FING = ['thumb', 'index', 'middle', 'ring', 'pinky']

class Body:
    """A shaped human: `v` in MakeHuman's A pose, `pose()` takes any point set with rig weights to the game's rest pose."""
    def __init__(s, v, height):
        s.v = v; j = s.j
        s.floor = v[:13380, 1].min(); s.top = v[:13380, 1].max(); s.k = height / (s.top - s.floor)
        R = {n: np.eye(3) for n in RN}; H = {}
        def chain(n, Rp, pos): R[n] = Rp; H[n] = pos
        M = {}
        for n in RN: M[n] = (np.eye(3), np.zeros(3))
        def setb(n, Rn, head): M[n] = (Rn, head - Rn @ j(n))
        ap = lambda n, p: M[n][0] @ p + M[n][1]
        for sd, sx in (('l', 1), ('r', -1)):
            # legs straight down, toes a little out
            a, b, c = j('thigh_' + sd), j('calf_' + sd), j('foot_' + sd)
            R1 = rotTo(b - a, np.array([sx * 0.012, -1, 0.0])); setb('thigh_' + sd, R1, a)
            kn = ap('thigh_' + sd, b); R2 = rotTo(c - b, np.array([sx * 0.0, -1, -0.035])); setb('calf_' + sd, R2, kn)
            an = ap('calf_' + sd, c); toe = j('ball_' + sd, 'tail') - c; yaw = np.arctan2(toe[0], toe[2]); Rf = rotAx(np.array([0, 1., 0]), sx * 0.12 - yaw)
            setb('foot_' + sd, Rf, an); M['ball_' + sd] = M['foot_' + sd]
            # arms straight down, palms towards the thighs
            a, b, c = j('upperarm_' + sd), j('lowerarm_' + sd), j('hand_' + sd); dn = np.array([sx * 0.03, -1, 0.0])
            a2 = a + np.array([sx * -0.04, -0.1, -0.05])
            R1 = rotTo(b - a, dn); setb('upperarm_' + sd, R1, a2); el = ap('upperarm_' + sd, b)
            fd = np.array([0.0, -1, 0.09]); R2 = rotTo(c - b, fd)
            mid, idx, pin = j('middle_01_' + sd), j('index_01_' + sd), j('pinky_01_' + sd)
            across = R2 @ (idx - pin); across[1] = 0; tw = np.arctan2(across[0], across[2])  # index should end up in front of the little finger
            tw = -tw + sx * -0.12; ax = np.array([0, 1., 0])
            setb('lowerarm_' + sd, rotAx(ax, tw * 0.55) @ R2, el); wr = ap('lowerarm_' + sd, c)
            Rh0 = rotAx(ax, tw) @ R2; hd = Rh0 @ (mid - c); Rh = rotTo(hd, np.array([sx * -0.12, -1, 0.05])) @ Rh0; setb('hand_' + sd, Rh, wr)
            palm = np.array([-sx, 0, 0.0]); curlAx = Rh @ (pin - idx); curlAx /= np.linalg.norm(curlAx)
            if (np.cross(curlAx, np.array([0, -1., 0])) @ palm) < 0: curlAx = -curlAx
            for fi, fn in enumerate(FING):
                Rp, pn = Rh, 'hand_' + sd
                for q, ang in enumerate((0.12, 0.16, 0.1) if fn == 'thumb' else (-0.22 + fi * 0.05, -0.02 + fi * 0.04, 0.0)):
                    n = f'{fn}_0{q + 1}_{sd}'; Rp = (rotTo(Rh @ (j('thumb_03_' + sd) - j(n)), np.array([sx * -.030, -.056, .034])) @ Rp if q == 0 else Rp) if fn == 'thumb' else rotAx(curlAx, ang) @ Rp; setb(n, Rp, ap(pn, j(n))); pn = n
        s.M = np.stack([M[n][0] for n in RN]); s.t = np.stack([M[n][1] for n in RN]); 
        P = lambda p: (p - np.array([0, s.floor, 0])) * s.k
        J = np.zeros((NB, 3)); th = P(j('thigh_l'))
        J[1] = [0, th[1] + 0.03, th[2]]; J[2] = P(j('spine_02')); J[3] = P(j('spine_03')); J[4] = P(j('neck_01')) - [0, 0.01, 0]; J[5] = P(j('head')); J[:, 0] = 0
        for sd, k in (('l', 0), ('r', 3)):
            for n, b in (('upperarm_', 6), ('lowerarm_', 7), ('hand_', 8), ('thigh_', 12), ('calf_', 13), ('foot_', 14)): J[b + k] = P(ap(n + sd, j(n + sd)))
        ey = lambda a, b: P((v[a:b].min(0) + v[a:b].max(0)) / 2)
        J[20], J[21] = ey(14598, 14670), ey(14670, 14742); J[19] = [0, J[20][1], J[20][2]]; J[18] = [0, J[5][1] - 0.005, J[5][2] + 0.03]
        s.J = J; s.V = s.pose(v, Wm)
        # the shoes have soles: stand the person on them
        s.nrm = normals(s.V, FV)
    def j(s, n, e='head'): return s.v[RJ[RB[n][e]]].mean(0)
    def pose(s, p, w):
        q = np.einsum('vb,bij,vj->vi', w, s.M, p) + w @ s.t; return (q - np.array([0, s.floor, 0])) * s.k

def normals(V, F):
    n = np.zeros((len(V), 3)); F = np.asarray(F)
    tri = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F
    c = np.cross(V[tri[:, 1]] - V[tri[:, 0]], V[tri[:, 2]] - V[tri[:, 0]])
    for i in range(3): np.add.at(n, tri[:, i], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)

# ---------- clothes and hair, fitted to a shaped body through their .mhclo tables ----------
class Clo:
    cache = {}
    def __init__(s, path):
        z = np.load(D + path + '.npz'); s.F, s.FT, s.UV = z['fvert'].astype(int), z['fuvs'].astype(int), z['texco'].astype(np.float64)
        s.i, s.w, s.o, s.sc = [], [], [], {}
        for l in open(D + path + '.mhclo', encoding='utf8', errors='replace'):
            p = l.split()
            if not p or p[0][0] == '#': continue
            if p[0] in ('x_scale', 'y_scale', 'z_scale'): s.sc['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3]))
            elif p[0] == 'delete_verts': break
            elif re.fullmatch(r'-?\d+', p[0]):
                if len(p) == 1: s.i.append([int(p[0])] * 3); s.w.append([1, 0, 0]); s.o.append([0, 0, 0])
                elif len(p) >= 9: s.i.append([int(x) for x in p[:3]]); s.w.append([float(x) for x in p[3:6]]); s.o.append([float(x) for x in p[6:9]])
        s.i, s.w, s.o = np.array(s.i), np.array(s.w), np.array(s.o)
        nv = s.F.max() + 1; s.i, s.w, s.o = s.i[:nv], s.w[:nv], s.o[:nv]
    @staticmethod
    def get(p):
        if p not in Clo.cache: Clo.cache[p] = Clo(p)
        return Clo.cache[p]
    def fit(s, v):
        sc = np.array([abs(v[s.sc[a][0]][a] - v[s.sc[a][1]][a]) / s.sc[a][2] if a in s.sc else 1 for a in range(3)])
        return (v[s.i] * s.w[:, :, None]).sum(1) + s.o * sc
    def weights(s, W): x = np.clip((W[s.i] * s.w[:, :, None]).sum(1), 0, None); return x / x.sum(1, keepdims=True)

# ---------- parts ----------
parts = []; meta = {'bodies': [], 'heads': []}
def add(name, V, N, uv, F, W, kind, alpha=None, L=None, **kw):
    """V,N per corner-index space: F (tri) indexes into rows of V/uv/W already unified"""
    W4 = np.argsort(-W, axis=1)[:, :4]; w4 = np.take_along_axis(W, W4, 1); w4 = w4 / w4.sum(1, keepdims=True)
    parts.append(dict(name=name, V=V.astype(np.float32), N=N.astype(np.float32), uv=uv.astype(np.float32), F=np.asarray(F).astype(np.uint32), J=W4.astype(np.uint8), W=w4.astype(np.float32),
                      kind=kind, alpha=np.ones(len(V), np.float32) if alpha is None else alpha.astype(np.float32), lod=L or [3000, 900, 250], **kw))
def unify(F, FT, V, N, UV, W, extra=None):
    """quads with separate uv indices -> unique (vertex, uv) rows and triangles"""
    k = F.astype(np.int64) * 1000003 + FT; u, inv = np.unique(k, return_inverse=True); inv = inv.reshape(F.shape)
    vi, ti = u // 1000003, u % 1000003
    tri = np.concatenate([inv[:, [0, 1, 2]], inv[:, [0, 2, 3]]]) if F.shape[1] == 4 else inv
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    return vi, tri, V[vi], N[vi], UV[ti], W[vi]

# ---------- atlas ----------
AW = 4096; atlas = Image.new('RGBA', (AW, AW), (255, 255, 255, 255)); natlas = Image.new('RGB', (AW // 2, AW // 2), (128, 128, 255)); rects = {}
class Packer:
    """collects sheets, then places them tallest first on a skyline"""
    def __init__(s): s.q = []
    def put(s, name, w, h, img=None, nimg=None): s.q.append((name, w, h, img, nimg))
    def pack(s):
        sky = np.zeros(AW // 32, int)
        for name, w, h, i, n in sorted(s.q, key=lambda r: (-r[2], -r[1])):
            c = -(-w // 32); best = min(range(len(sky) - c + 1), key=lambda x: (sky[x:x + c].max(), x)); y = int(sky[best:best + c].max()); assert y + h <= AW, ('atlas full', name)
            sky[best:best + c] = y + h; rects[name] = (best * 32, y, w, h)
            if i is not None: atlas.paste(i.convert('RGBA').resize((w, h), Image.LANCZOS), (best * 32, y))
            if n is not None: natlas.paste(n.convert('RGB').resize((w // 2, h // 2), Image.LANCZOS), (best * 16, y // 2))
        return int(sky.max())
def touv(uv, name, crop=(0, 0, 1, 1)):
    """texture uv (v up) inside `crop` (x0,y0,x1,y1 with y down) -> atlas uv (v down)"""
    r = rects[name]; x = (uv[:, 0] - crop[0]) / (crop[2] - crop[0]); y = (1 - uv[:, 1] - crop[1]) / (crop[3] - crop[1])
    e = 0.002; return np.stack([(r[0] + np.clip(x, e, 1 - e) * r[2]) / AW, (r[1] + np.clip(y, e, 1 - e) * r[3]) / AW], 1)
im = lambda p: Image.open(D + p)
def arr(i): return np.asarray(i).astype(np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))

# skins: light and dark photographs of the same uv layout, mixed to Egyptian complexions
HC = (0.635, 0.17, 1.0, 0.865); SKW, SKH, SKB = 512, 960, 384
SK = [('young_lightskinned_male_diffuse', 'young_darkskinned_male_diffuse', .30, 0), ('young_lightskinned_male_diffuse2', 'young_darkskinned_male_diffuse', .22, 1), ('middleage_lightskinned_male_diffuse', 'middleage_darkskinned_male_diffuse', .32, 2),
      ('middleage_lightskinned_male_diffuse2', 'middleage_darkskinned_male_diffuse', .25, 0), ('old_lightskinned_male_diffuse', 'old_darkskinned_male_diffuse', .30, 0),
      ('young_lightskinned_female_diffuse2', 'young_darkskinned_female_diffuse', .15, 0), ('young_lightskinned_female_diffuse3', 'young_darkskinned_female_diffuse', .22, 0), ('middleage_lightskinned_female_diffuse', 'middleage_darkskinned_female_diffuse', .24, 0)]
# masks painted in uv space from positions on the base mesh
def uvmask(fn, size):
    """rasterise a per-vertex scalar over the head's uv layout"""
    m = Image.new('F', (size, size)); d = ImageDraw.Draw(m); val = fn(BC)
    for f, t in zip(FV, FT):
        vv = val[f].mean()
        if vv > 0.004: d.polygon([(UV[i, 0] * size, (1 - UV[i, 1]) * size) for i in t], fill=float(vv))
    return gaussian_filter(np.asarray(m), size / 256)
sst = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
def beardfn(v):
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    chin = sst(5.95, 6.12, y) * (1 - sst(6.52, 6.62, y)) * sst(0.5, 0.75, z)                                  # chin and jaw
    side = sst(6.0, 6.15, y) * (1 - sst(6.5 + 0.9 * np.clip((1.25 - z) / 0.7, 0, 1), 6.68 + 0.9 * np.clip((1.25 - z) / 0.7, 0, 1), y)) * sst(0.32, 0.5, x) * sst(0.28, 0.42, z)
    return np.maximum(chin, side * .8)
def moustfn(v):
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    return sst(6.755, 6.785, y + x * 0.22) * (1 - sst(6.87, 6.92, y + x * 0.3)) * (1 - sst(0.25, 0.36, x)) * sst(1.2, 1.35, z)
CL = 'clothes/'; TC = (0, 0, 1, 0.5); JC = (0, 0.42, 1, 1.0)
BROWS = ['eyebrow001', 'eyebrow006', 'eyebrow009', 'eyebrow011']
if len(sys.argv) > 4 and sys.argv[4] == 'geo': z = json.load(open(OUT + 'sheet.json')); rects.update(z['rects']); meta.update(z['meta'])  # geometry-only rerun
else:
    pk = Packer(); skinmean = []
    bm = uvmask(lambda v: np.maximum(beardfn(v), moustfn(v)), 2048)
    strokes = gaussian_filter(rng.random((2048, 2048)), (2.2, 0.8)); strokes = (strokes - strokes.mean()) / strokes.std()
    for i, (a, b, k, stub) in enumerate(SK):
        A, Bk = arr(im(f'skins/textures/{a}.png').convert('RGB')), arr(im(f'skins/textures/{b}.png').convert('RGB'))
        # match the dark photo's average to the light one's hue range first so mixing keeps skin detail from both
        X = A * (1 - k) + Bk * k; g = X.mean(2, keepdims=True); X = g + (X - g) * 0.88
        if stub: X = X * (1 - (np.clip(bm, 0, 1) * np.clip(0.30 + 0.16 * strokes, 0, .75) * (0.6 if stub == 1 else 0.85))[..., None] * np.array([.9, .95, 1.0]))
        y0, y1, x0, x1 = [int(q * 2048) for q in (HC[1], HC[3], HC[0], HC[2])]
        pk.put(f'skh{i}', SKW, SKH, img(X[y0:y1, x0:x1]))
        face = X[int(.47 * 2048):int(.56 * 2048), int(.70 * 2048):int(.76 * 2048)]; skinmean.append([float(q) for q in np.median(face.reshape(-1, 3), 0)])
    for i, (a, b, k, stub) in enumerate(SK):
        A, Bk = arr(im(f'skins/textures/{a}.png').convert('RGB')), arr(im(f'skins/textures/{b}.png').convert('RGB')); X = A * (1 - k) + Bk * k; g = X.mean(2, keepdims=True); X = g + (X - g) * 0.88
        pk.put(f'skb{i}', SKB, SKB, img(X))

    def grey(im_, white=0.86, keep=0.0, ref=None, soft=1.0):
        a = arr(im_.convert('RGBA')); l = a[..., :3] @ np.array([.3, .59, .11]); op = a[..., 3] > .5
        m = np.percentile(l[ref] if ref is not None else l[op], 60); l = (l / m - 1) * soft + 1; g = np.clip(l * white, 0, 1)[..., None].repeat(3, 2)
        return img(g * (1 - keep) + a[..., :3] * keep)
    def patch(im_, box, src):  # paint over printed marks with nearby cloth
        c = im_.crop((box[0] + src[0], box[1] + src[1], box[2] + src[0], box[3] + src[1])); m = Image.new('L', c.size, 0); ImageDraw.Draw(m).rectangle((12, 12, c.size[0] - 12, c.size[1] - 12), fill=255); im_.paste(c, box[:2], m.filter(ImageFilter.GaussianBlur(8))); return im_
    def nm(n, p='normal'):
        f = f'{CL}{n}/{n}_{p}.png'; return im(f) if os.path.exists(D + f) else None
    def withao(i, n, k=0.75):
        f = f'{CL}{n}/{n}_ao.png'
        if not os.path.exists(D + f): return i
        ao = arr(im(f).convert('L').resize(i.size)); a = arr(i.convert('RGB')); return img(a * (1 - k + k * ao)[..., None])
    # plain shirt sheet: folds only, no print
    tee = im(CL + 'male_casualsuit06/male_casualsuit06_diffuse.png').convert('RGB')
    print('sheet sizes', tee.size)
    tee = patch(tee, (930, 240, 1340, 440), (0, 230)); tee = patch(tee, (400, 200, 640, 330), (0, 230))
    tg = arr(withao(grey(tee, .9), 'male_casualsuit06'))
    def teevar(kind):
        a = tg.copy(); h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]
        if kind == 'stripe': a *= np.where((yy % 116) < 58, 1.0, .36)[..., None]
        if kind == 'foot':  # a plain home-made football shirt: chest band and a big number
            a *= np.where((xx % 170) < 85, 1.0, .82)[..., None]
            L = Image.new('L', (w, h), 0); d = ImageDraw.Draw(L); fp = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
            if os.path.exists(fp):
                for cx in (0.19, 0.537): d.text((cx * w, 0.235 * h), '10', font=ImageFont.truetype(fp, 190), fill=255, anchor='mm')
            q = arr(L)[..., None]; a = a * (1 - q) + q * 1.0
        if kind == 'plaid': a *= (1 - .32 * ((yy % 128) < 40) - .32 * ((xx % 128) < 40) + .16 * ((yy % 128) > 118) + .16 * ((xx % 128) > 118))[..., None]
        return img(a)
    nt = nm('male_casualsuit06')
    for k in ('plain', 'stripe', 'foot', 'plaid'): pk.put('tee_' + k, 1024, 512, teevar(k).crop((0, 0, 2048, 1024)), nt.crop((0, 0, 2048, 1024)) if nt else None)
    jeans = withao(grey(im(CL + 'male_casualsuit06/male_casualsuit06_diffuse.png'), .95, .0, soft=.8), 'male_casualsuit06').crop((0, 860, 2048, 2048))
    pk.put('jeans', 960, 544, jeans, nt.crop((0, 860, 2048, 2048)) if nt else None)
    for n, sz, wh in (('male_casualsuit03', 768, .8), ('male_casualsuit05', 768, .72), ('male_casualsuit01', 768, .82), ('male_elegantsuit01', 768, .8), ('female_casualsuit01', 768, .85), ('female_elegantsuit01', 768, .82)):
        s0 = im(f'{CL}{n}/{n}_diffuse.png').convert('RGB')
        if n == 'female_casualsuit01': s0 = patch(s0, (1390, 200, 1790, 660), (-1000, 0))
        pk.put(n, sz, sz, withao(grey(s0, wh, soft={'male_casualsuit03': .5, 'female_elegantsuit01': .38}.get(n, .9)), n), nm(n))
    for n in ('shoes01', 'shoes03', 'shoes05', 'shoes06'):
        s0 = im(f'{CL}{n}/{n}_diffuse.png').convert('RGB')
        if n == 'shoes05': s0 = img(arr(s0) * 1.0); 
        pk.put(n, 384, 384, grey(s0, .75 if n != 'shoes03' else .6), nm(n))
    HAIRS = ['short01', 'short02', 'short04', 'long01', 'ponytail01']
    def hairimg(n):
        p = [f for f in sorted(os.listdir(D + 'hair/' + n)) if f.endswith('.png') and 'diffuse' in f][0]; a = arr(im(f'hair/{n}/{p}').convert('RGBA')); l = a[..., :3] @ np.array([.3, .59, .11]); op = a[..., 3] > .5
        l = np.clip((l / np.percentile(l[op], 70)) * .6, 0, 1); lb = l.copy(); w = a[..., 3]; bl = gaussian_filter(l * w, 12) / np.maximum(gaussian_filter(w, 12), 1e-3); l = np.where(w > .2, l, bl)
        return img(np.dstack([l, l, l, w]))
    for n in HAIRS: pk.put('hair_' + n, 512, 512, hairimg(n))
    # brows, lashes, iris
    def alphaimg(p, dark=.35):
        a = arr(im(p).convert('RGBA')); a[..., :3] = dark; return img(a)
    BROWS = ['eyebrow001', 'eyebrow006', 'eyebrow009', 'eyebrow011']
    for n in BROWS: pk.put(n, 256, 128, alphaimg(f'eyebrows/{n}/{n}.png', .45))
    lash = [f for f in sorted(os.listdir(D + 'eyelashes/eyelashes01')) if f.endswith('.png')][0]; pk.put('lash', 256, 128, alphaimg('eyelashes/eyelashes01/' + lash, .06))
    pk.put('eye', 256, 256, im('eyes/materials/brown_eye.png'))
    # short beard hair with ragged alpha, multiplied by per-vertex alpha at the borders
    bh = gaussian_filter(rng.random((512, 512)), (5, .9), mode='wrap'); bh = (bh - bh.min()) / (bh.max() - bh.min()); pk.put('beard', 256, 256, img(np.dstack([.45 + .5 * bh] * 3 + [np.clip(bh * 1.9 - .15, 0, 1)])))
    # cloth for robes and scarves: a fine weave, woven stripes, and a placket down the front
    def cloth(kind, w=768, h=768):
        n = gaussian_filter(rng.random((h, w)), (0.6, 3), mode='wrap') + gaussian_filter(rng.random((h, w)), (3, 0.6), mode='wrap'); n = (n - n.mean()) / n.std()
        a = .86 + n * .022; yy, xx = np.mgrid[0:h, 0:w]
        if kind != 'plain': a *= np.where((xx % 14) < 2, .82, 1)
        if kind == 'front':
            c = np.abs(xx - w / 2); a *= np.where((c < 15) & (yy < h * .42), .93, 1); a *= np.where((np.abs(c - 14) < 1.3) & (yy < h * .42), .68, 1)
            for i in range(5): a *= np.where((xx - w / 2) ** 2 + (yy - h * (.09 + i * .065)) ** 2 < 12, .45, 1)
        return img(np.dstack([a] * 3))
    for k in ('front', 'back', 'plain'): pk.put('robe_' + k, 416, 416, cloth(k))
    pk.put('white', 32, 32, Image.new('RGB', (32, 32), (255, 255, 255)))
    print('atlas used to', pk.pack()); meta['white'] = [(rects['white'][0] + 16) / AW, (rects['white'][1] + 16) / AW]
    meta['skins'] = [dict(h=rects[f'skh{i}'], b=rects[f'skb{i}'], mean=skinmean[i]) for i in range(len(SK))]
    # keep colours running past island borders so mipmaps don't pick up the empty background
    atlas.save(OUT + 'atlas.png'); natlas.save(OUT + 'normal.png')
    json.dump(dict(rects=rects, meta=meta), open(OUT + 'sheet.json', 'w'))

# ---------- implicit garments ----------
def clip(V, F, f, *A):
    """cut a triangle mesh along f = 0, keeping f > 0; A are extra per-vertex arrays, interpolated"""
    keep = f > 0; c = keep[F].sum(1); out = [F[c == 3]]; V = list(V); A = [list(a) for a in A]; nw = {}
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in nw:
            t = f[a] / (f[a] - f[b]); nw[k] = len(V); V.append(V[a] * (1 - t) + V[b] * t)
            for x in A: x.append(x[a] * (1 - t) + x[b] * t)
        return nw[k]
    ex = []
    for t in F[(c > 0) & (c < 3)]:
        k = keep[t]; r = {(1, 0, 0): 0, (0, 1, 0): 1, (0, 0, 1): 2, (0, 1, 1): 0, (1, 0, 1): 1, (1, 1, 0): 2}[tuple(int(q) for q in k)]; a, b, d = t[r], t[(r + 1) % 3], t[(r + 2) % 3]
        if k.sum() == 1: ex.append([a, mid(a, b), mid(a, d)])
        else: p, q = mid(a, b), mid(a, d); ex += [[p, b, d], [p, d, q]]
    F = np.concatenate(out + ([np.array(ex)] if ex else [])); u, inv = np.unique(F, return_inverse=True)
    return [np.array(V)[u], inv.reshape(-1, 3)] + [np.array(x)[u] for x in A]
def edges(F):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); s = {tuple(x) for x in e}; return [(a, b) for a, b in s if (b, a) not in s]
def smooth(V, F, n=4, lam=.5, fix=None):
    import scipy.sparse as sp
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); M = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V),) * 2).tocsr(); M.data[:] = 1; d = np.maximum(np.asarray(M.sum(1)), 1); V = V.copy()
    for i in range(n):
        for l in (lam, -lam * 1.04): dV = M @ V / d - V; dV = dV if fix is None else dV * (~fix)[:, None]; V = V + l * dV
    return V
def hemmed(V, F, W, depth):
    """fold every open edge inwards so cloth has thickness; depth(p) -> offset"""
    E = edges(F); b = sorted({i for e in E for i in e}); m = {k: len(V) + i for i, k in enumerate(b)}
    return np.concatenate([V, V[b] + depth(V[b])]), np.concatenate([F, np.array([[q for q in (e[1], e[0], m[e[0]])] for e in E]), np.array([[e[1], m[e[0]], m[e[1]]] for e in E])]), np.concatenate([W, W[b]])
def field(lo, hi, h): g = [np.arange(lo[i], hi[i], h) for i in range(3)]; return g, np.stack(np.meshgrid(*g, indexing='ij'), -1).reshape(-1, 3)
def iso(f, g, h, lo, sg=1.0):
    f = f.reshape([len(x) for x in g]); f = gaussian_filter(f, sg); V, F, _, _ = marching_cubes(f, 0, spacing=(h,) * 3); V += np.array(lo)
    n = normals(V, F); c = V + n * 1e-3
    return V, F
def biggest(V, F):
    import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components
    _, l = connected_components(sp.coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(V),) * 2)); m = np.argmax(np.bincount(l)); F = F[l[F[:, 0]] == m]; u, i = np.unique(F, return_inverse=True); return V[u], i.reshape(-1, 3)
def outward(V, F, P):  # make triangles face away from the body
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); c = V[F].mean(1); _, i = P.query(c); s = ((c - P.data[i]) * n).sum(1); return F if (s > 0).mean() > .5 else F[:, ::-1]

def robe(B, fem, seed):
    """a galabeya / abaya: loose shell round torso and sleeves, cloth falling straight from the widest points, with folds"""
    A = (B.v - np.array([0, B.floor, 0])) * B.k; r = np.random.default_rng(seed)
    armw = Wg[:, 6] + Wg[:, 7] + Wg[:, 9] + Wg[:, 10]; hand = Wg[:, 8] + Wg[:, 11]; hd = Wg[:, 5] + Wg[:, 18] + Wg[:, 19]
    ids = np.unique(FV); use = ids[(hand[ids] < .6) & (hd[ids] < .3)]; P = A[use]
    # densify
    q = FV[np.isin(FV, use).all(1)]; P = np.concatenate([P, A[q].mean(1), (A[q[:, 0]] + A[q[:, 1]]) / 2, (A[q[:, 1]] + A[q[:, 2]]) / 2])
    aw = np.concatenate([armw[use], armw[q].mean(1), armw[q[:, :2]].mean(1), armw[q[:, 1:3]].mean(1)]); kd = cKDTree(P)
    h = .0115; lo = np.array([-.85, .05, -.36]); hi = np.array([.85, 1.56, .40]); g, X = field(lo, hi, h)
    dist, ni = kd.query(X, distance_upper_bound=.13, workers=-1); ok = np.isfinite(dist); a = np.zeros(len(X)); a[ok] = aw[ni[ok]]
    wr = B.v[RJ[RB['hand_l']['head']]].mean(0); wr = (wr - np.array([0, B.floor, 0])) * B.k; sh = (B.j('upperarm_l') - np.array([0, B.floor, 0])) * B.k
    ax = wr - sh; L = np.linalg.norm(ax); ax /= L; mir = X.copy(); mir[:, 0] = np.abs(mir[:, 0]); ts = np.clip(((mir - sh) @ ax) / L, 0, 1.2)
    d0 = .013 + a * (.007 + .020 * ts ** 1.3); f = np.where(ok, dist, .13) - d0
    # skirt: support radius per angle and height, never narrower than anything above it
    nt = 96; hipz = B.J[1][2]; ys = np.arange(.05, 1.32, .02); torso = P[aw < .12]; R = np.zeros((len(ys), nt)); th = np.arctan2(torso[:, 0], torso[:, 2] - hipz); rad = np.hypot(torso[:, 0], torso[:, 2] - hipz); tc = np.linspace(-np.pi, np.pi, nt, endpoint=False)
    for i, y in enumerate(ys):
        m = np.abs(torso[:, 1] - y) < .03
        if m.sum() < 5: continue
        R[i] = np.max(rad[m][None] * np.clip(np.cos(tc[:, None] - th[m][None]), 0, 1), 1)
    cur = R[-1].copy()
    for i in range(len(ys) - 2, -1, -1): cur = np.maximum(R[i] + .004, cur * .998 + .0009 * (1.25 if fem else 1)); R[i] = cur
    R = gaussian_filter1d(gaussian_filter1d(R, 2, axis=1, mode='wrap'), 3, axis=0) + .012
    ph = r.random(6) * 6.28; amp = np.clip((1.02 - ys) / .9, 0, 1)[:, None] ** 1.1
    fold = sum(c * np.sin(k * tc[None] + p + .8 * np.sin(ys[:, None] * 2.2 + p)) for c, k, p in ((.35, 5, ph[0]), (.42, 9, ph[1]), (.3, 13, ph[2]), (.18, 19, ph[3]))); R = R + amp * (.017 * fold + .008)
    from scipy.ndimage import map_coordinates
    tq = np.arctan2(X[:, 0], X[:, 2] - hipz); rq = np.hypot(X[:, 0], X[:, 2] - hipz); yi = np.clip((X[:, 1] - ys[0]) / .02, 0, len(ys) - 1); ti = (tq + np.pi) / (2 * np.pi) * nt
    Rq = map_coordinates(np.concatenate([R, R[:, :1]], 1), [yi, ti % nt], order=1); f2 = (rq - Rq) * .85; f2 = np.where(X[:, 1] > 1.18, f2 + (X[:, 1] - 1.18) * 1.2, f2)
    k = .03; hh = np.clip(.5 + .5 * (f2 - f) / k, 0, 1); f = f2 * (1 - hh) + f * hh - k * hh * (1 - hh)
    V, F = iso(f, g, h, lo); V, F = biggest(V, F); V = smooth(V, F, 5)
    neck = (B.j('neck_01') - np.array([0, B.floor, 0])) * B.k
    V, F = clip(V, F, V[:, 1] - .095); V, F = clip(V, F, neck[1] + .014 - (V[:, 2] - neck[2]) * (.42) - V[:, 1] + .3 * np.abs(V[:, 0]) * 0 + 10 * (np.abs(V[:, 0]) > .13))
    m = V.copy(); m[:, 0] = np.abs(m[:, 0]); V, F = clip(V, F, L - .004 - (m - sh) @ ax + 10 * (m[:, 0] < sh[0] + (wr[0] - sh[0]) * .55))
    V, F = biggest(V, F); F = outward(V, F, kd)
    # skin weights: from the nearest body, then legs shared smoothly across the skirt; the pose uses the full rig
    dd, i4 = cKDTree(A[ids]).query(V, k=6); w = 1 / (dd + .01) ** 2; w /= w.sum(1, keepdims=True); Wf = (Wm[ids][i4] * w[..., None]).sum(1); Wr = (Wg[ids][i4] * w[..., None]).sum(1)
    onarm = np.clip(Wr[:, 6:12].sum(1), 0, 1); onarm = np.where(V[:, 1] < .98, onarm * (np.abs(V[:, 0]) > .3), onarm)
    PV = B.pose(V / B.k + np.array([0, B.floor, 0]), Wf * 0 + np.eye(len(RN))[RI['pelvis']] * (1 - onarm)[:, None] + Wf * onarm[:, None])
    y = V[:, 1]; t = np.clip((B.J[1][1] + .03 - y) / .8, 0, 1) ; wl = np.clip(.5 + V[:, 0] / .26, 0, 1); wl = wl * wl * (3 - 2 * wl); Ws = np.zeros_like(Wr); up = t * .85; lowr = np.clip((B.J[13][1] - .02 - y) / .35, 0, 1) * .35
    Ws[:, 1] = 1 - up; Ws[:, 12] = up * wl * (1 - lowr); Ws[:, 15] = up * (1 - wl) * (1 - lowr); Ws[:, 13] = up * wl * lowr; Ws[:, 16] = up * (1 - wl) * lowr
    b = np.clip((B.J[1][1] + .13 - y) / .16, 0, 1)[:, None] * (1 - onarm)[:, None]; Wr = Wr * (1 - b) + Ws * b; Wr /= Wr.sum(1, keepdims=True)
    return V, PV, F, Wr

def split_planar(V0, F, *A):
    """front and back halves become separate uv charts"""
    n = np.cross(V0[F[:, 1]] - V0[F[:, 0]], V0[F[:, 2]] - V0[F[:, 0]]); side = (n[:, 2] < 0).astype(int); k = F * 2 + side[:, None]; u, inv = np.unique(k, return_inverse=True); return u // 2, u % 2, inv.reshape(-1, 3)

# ---------- people ----------
CASTS = [
    ('M0', dict(g='male', age=.05, muscle=.35, weight=-.1, height=.0), 1.765), ('M1', dict(g='male', age=.40, muscle=-.1, weight=.62, extra={'stomach/stomach-pregnant-incr': .22, 'head/head-fat-incr': .5}), 1.75),
    ('M2', dict(g='male', age=.66, muscle=-.35, weight=-.25), 1.735), ('F0', dict(g='female', age=.03, muscle=.0, weight=-.08, cup=-.25), 1.70), ('F1', dict(g='female', age=.40, muscle=-.1, weight=.5, cup=.1), 1.665)]
E3 = {'caucasian': .68, 'african': .24, 'asian': .08}
HEADS = [  # body, skin, race mix, face targets, hair styles, brow
    ('M0', 0, {'caucasian': .74, 'african': .2, 'asian': .06}, {'nose/nose-hump-incr': .25, 'chin/chin-prominent-incr': .3, 'head/head-rectangular': .35, 'eyebrows/eyebrows-trans-down': .25, 'cheek/*-cheek-bones-incr': .3}, ['short01', 'short04'], 0),
    ('M0', 1, E3, {'nose/nose-scale-horiz-incr': .35, 'nose/nose-hump-incr': .5, 'head/head-oval': .5, 'eyes/*-eye-scale-incr': .2, 'mouth/mouth-scale-horiz-incr': .3}, ['short04', 'short02'], 0),
    ('M0', 0, {'caucasian': .4, 'african': .55, 'asian': .05}, {'head/head-square': .4, 'nose/nose-point-down': .3, 'cheek/*-cheek-volume-decr': .4, 'chin/chin-width-incr': .3}, ['short02', 'short01'], 0),
    ('M0', 1, {'caucasian': .85, 'african': .1, 'asian': .05}, {'nose/nose-greek-incr': .4, 'head/head-invertedtriangular': .4, 'chin/chin-cleft-incr': .4, 'forehead/forehead-scale-vert-incr': .3}, ['short02', 'short04'], 2),
    ('M1', 2, E3, {'nose/nose-hump-incr': .6, 'nose/nose-scale-horiz-incr': .4, 'neck/neck-double-incr': .5, 'head/head-square': .3}, ['short04', 'short01'], 0),
    ('M1', 3, {'caucasian': .5, 'african': .45, 'asian': .05}, {'nose/nose-volume-incr': .5, 'head/head-round': .5, 'neck/neck-double-incr': .6, 'eyes/*-eye-bag-incr': .5}, ['short02'], 0),
    ('M1', 2, {'caucasian': .8, 'african': .15, 'asian': .05}, {'nose/nose-point-down': .5, 'mouth/mouth-laugh-lines-in': .5, 'head/head-rectangular': .5}, ['short01'], 2),
    ('M2', 4, E3, {'nose/nose-hump-incr': .6, 'nose/nose-scale-vert-incr': .3, 'cheek/*-cheek-inner-decr': .4, 'eyes/*-eye-bag-incr': .5}, ['short04'], 0),
    ('M2', 4, {'caucasian': .45, 'african': .5, 'asian': .05}, {'nose/nose-volume-incr': .4, 'head/head-oval': .5, 'mouth/mouth-laugh-lines-in': .6}, ['short02'], 0),
    ('F0', 5, {'caucasian': .8, 'african': .12, 'asian': .08}, {'eyes/*-eye-scale-incr': .25, 'nose/nose-scale-horiz-decr': .2, 'mouth/mouth-upperlip-volume-incr': .3, 'mouth/mouth-lowerlip-volume-incr': .3}, ['long01'], 2),
    ('F0', 6, E3, {'eyes/*-eye-scale-incr': .2, 'head/head-oval': .4, 'nose/nose-hump-incr': .2}, ['ponytail01'], 2),
    ('F0', 5, {'caucasian': .7, 'african': .15, 'asian': .15}, {'eyes/*-eye-scale-incr': .3, 'head/head-diamond': .4, 'cheek/*-cheek-bones-incr': .3}, ['long01', 'ponytail01'], 2),
    ('F0', 6, {'caucasian': .5, 'african': .45, 'asian': .05}, {'eyes/*-eye-scale-incr': .2, 'mouth/mouth-lowerlip-volume-incr': .4, 'head/head-round': .3}, ['hijab'], 2),
    ('F1', 7, E3, {'neck/neck-double-incr': .3, 'nose/nose-hump-incr': .3, 'head/head-round': .3}, ['hijab'], 2),
    ('F1', 7, {'caucasian': .8, 'african': .15, 'asian': .05}, {'nose/nose-scale-horiz-incr': .2, 'mouth/mouth-laugh-lines-in': .4, 'head/head-square': .2}, ['hijab', 'ponytail01'], 2)]
headY = lambda v: sst(5.95, 6.45, v[:, 1] + np.clip(.7 - v[:, 2], 0, 1.2) * -.15)
HF = FV.copy(); fc = BC[FV].mean(1); neckcut = fc[:, 1] + .22 * (fc[:, 2] - .3) * -1 > 5.80; ISHEAD = neckcut & (np.abs(fc[:, 0]) < 1.2)
bodies = {}
def coverage(V, N, cv, cf, reach=.05):
    """which points have cloth in front of them"""
    import trimesh; m = trimesh.Trimesh(cv, cf, process=False); hit = np.zeros(len(V), bool); o = V - N * .014
    loc, ri, _ = m.ray.intersects_location(o, N, multiple_hits=False); d = np.linalg.norm(loc - o[ri], axis=1); hit[ri[d < reach + .014]] = True; return hit
def skinpart(name, B, faces, cv, cf, reach=.05, uvreg='b', kind='skin', L=None, keepring=1, V=None, N=None):
    V = B.V if V is None else V; N = B.nrm if N is None else N; ids = np.unique(faces); cov = np.zeros(NV, bool); cov[ids] = coverage(V[ids], N[ids], cv, cf, reach) if cf is not None else False
    hid = cov.copy()
    for _ in range(keepring): nh = np.zeros(NV, bool); op = ~hid[faces]; nh[np.unique(faces[op.any(1)])] = True; hid = hid & ~nh
    sel = ~hid[faces].all(1)
    if not sel.any(): return
    V2 = V - N * np.where(cov, .0045, 0)[:, None]; vi, tri, v, n, uv, w = unify(faces[sel], FTof[sel_index(faces)][sel], V2, N, UV, Wg)
    add(name, v, n, skinuv(uv, uvreg), tri, w, kind, L=L)
_fk = {tuple(f): i for i, f in enumerate(FV)}; FTof = FT
def sel_index(faces): return np.array([_fk[tuple(f)] for f in faces])
def skinuv(uv, reg):  # tile-local; the game adds the chosen skin's rectangle
    c = HC if reg == 'h' else (0, 0, 1, 1); return np.stack([(uv[:, 0] - c[0]) / (c[2] - c[0]), (1 - uv[:, 1] - c[1]) / (c[3] - c[1])], 1)

def body_job(job):
    global parts; parts = []; bn, m, hgt = job
    v = human(race=E3, **m); B = Body(v, hgt); fem = m['g'] == 'female'; shoe_lift = 0
    print(bn, 'joints', B.J[[1, 5, 6, 7, 8, 12, 13, 14]].round(3).tolist())
    mb = dict(name=bn, J=[[round(float(q), 4) for q in j] for j in B.J])
    def cloth_part(path, sel=None, clipf=None):
        c = Clo.get(path); p = c.fit(B.v); w53 = c.weights(Wm); w = c.weights(Wg); V = B.pose(p, w53); N = normals(V, c.F); return c, V, N, w
    bonesum = lambda w, ks: w[:, ks].sum(1)
    sheets = {}
    def piece(name, path, rect, which, kind='cloth', crop=(0, 0, 1, 1), L=None, variants=None, hem=None):
        """top or bottom of a suit: whole connected pieces, chosen by height of their centre"""
        c, V, N, w = cloth_part(path)
        if which == 'bot' and 'chinos' not in name: V = V - N * (np.clip((V[:, 1] - B.J[1][1] - .01) / .03, 0, 1) * (w[:, 6:12].sum(1) < .3) * .014)[:, None]  # waistbands sit under untucked shirts
        if fem and name.endswith('top.shirt'): dn = np.clip((B.J[1][1] + .13 - V[:, 1]) / .10, 0, 1) * (w[:, 6:12].sum(1) < .3); V = V + np.stack([V[:, 0] * .06 * dn, -.055 * dn, (V[:, 2] - B.J[1][2]) * .06 * dn], 1)
        import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components
        e = np.concatenate([c.F[:, [0, 1]], c.F[:, [1, 2]], c.F[:, [2, 3]]]); _, lb = connected_components(sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V),) * 2)); yc = np.array([(V[lb == q][:, 1].max() + V[lb == q][:, 1].min()) / 2 for q in range(lb.max() + 1)])
        fi = (yc[lb][c.F[:, 0]] > B.J[1][1] * .98) == (which == 'top')
        if len(yc) == 1: fi = ((V[c.F].mean(1)[:, 1] > B.J[1][1] + .075) | (w[c.F][:, :, 6:12].sum(2).mean(1) > .4)) == (which == 'top')  # shirt sewn to the trousers: cut at the belt
        F, FTc = c.F[fi], c.FT[fi]
        if not len(F): print('  empty', name, yc.round(2), flush=True); return None
        if hem is not None: q = V[F].mean(1)[:, 1] > hem; F, FTc = F[q], FTc[q]
        vi, tri, v2, n2, uv, w2 = unify(F, FTc, V, N, c.UV, w)
        for vn in (variants or [None]): add(name + ('' if vn is None else '.' + vn), v2, n2, touv(uv, rect if vn is None else 'tee_' + vn, crop), tri, w2, kind, L=L) if vn in (None, 'plain') else parts.append(None) or parts.pop()
        return V, np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
    body = FV[~ISHEAD]; wa = Wg[:, 6:12].sum(1)[body].mean(1); bc = B.V[body].mean(1); upper = body[(bc[:, 1] > B.J[1][1]) | (wa > .3)]; lower = body[~((bc[:, 1] > B.J[1][1]) | (wa > .3)) & (bc[:, 1] > .10) & (bc[:, 1] < B.J[12][1] - .03)]; upper = body[((bc[:, 1] > B.J[3][1]) | (wa > .3)) & (bc[:, 1] > .5)]
    mm = 'male_casualsuit0'
    if fem:
        tops = [('tee', 'female_casualsuit01', 'female_casualsuit01', (0, 0, 1, 1), None), ('shirt', 'female_elegantsuit01', 'female_elegantsuit01', (0, 0, 1, 1), None)]
        bots = [('jeans', 'female_casualsuit01', 'female_casualsuit01', None)]
    else:
        tops = [('tee', mm + '6', 'tee_plain', TC, None), ('long', mm + '2', None, None, None), ('shirt', mm + '3', mm + '3', (0, 0, 1, 1), None), ('jacket', mm + '5', mm + '5', (0, 0, 1, 1), None), ('dress', mm + '1', mm + '1', (0, 0, 1, 1), None), ('suit', 'male_elegantsuit01', 'male_elegantsuit01', (0, 0, 1, 1), None)]
        bots = [('jeans', mm + '6', 'jeans', JC), ('chinos', mm + '1', mm + '1', (0, 0, 1, 1)), ('slacks', 'male_elegantsuit01', 'male_elegantsuit01', (0, 0, 1, 1))]
    if bn == 'M2': tops = [t for t in tops if t[0] in ('shirt', 'jacket', 'dress')]; bots = bots[:2]
    if bn == 'M1': tops = [t for t in tops if t[0] != 'suit']; bots = bots[:2]
    anybot = None
    for n, p, r, cr in bots if not fem else [(b[0], b[1], b[2], (0, 0, 1, 1)) for b in bots]:
        g = piece(f'{bn}.bot.{n}', f'{CL}{p}/{p}', r, 'bot', crop=cr, L=[1900, 520, 170]); anybot = anybot or g
        skinpart(f'{bn}.legs.{n}', B, lower, *g, L=[300, 120, 40])
    if not fem and bn != 'M2':
        hem = B.J[13][1] + .03; g = piece(f'{bn}.bot.shorts', f'{CL}{mm}6/{mm}6', 'jeans', 'bot', crop=JC, L=[1100, 340, 110], hem=hem); skinpart(f'{bn}.legs.shorts', B, lower, *g, L=[900, 260, 90])
    for n, p, r, cr, _ in tops:
        if n == 'long': continue
        g = piece(f'{bn}.top.{n}', f'{CL}{p}/{p}', r, 'top', crop=cr, L=[2600, 700, 220])
        if g is None: continue
        cv = np.concatenate([g[0], anybot[0]]); cf = np.concatenate([g[1], anybot[1] + len(g[0])]); skinpart(f'{bn}.arms.{n}', B, upper, cv, cf, L=[2000, 520, 130])
    for n in (['shoes01', 'shoes05'] if fem else ['shoes01', 'shoes03', 'shoes05', 'shoes06']):
        c, V, N, w = cloth_part(f'{CL}{n}/{n}'); keepf = V[c.F].mean(1)[:, 1] < (.105 if fem else .19); lift = -V[:, 1].min(); vi, tri, v2, n2, uv, w2 = unify(c.F[keepf], c.FT[keepf], V, N, c.UV, w); add(f'{bn}.shoes.{n}', v2 + [0, lift * .6, 0], n2, touv(uv, n), tri, w2, 'shoe', L=[900, 240, 80])
    # robe
    V0, PV, F, w = robe(B, fem, 11 + ord(bn[1]) + 2 * fem); N = normals(PV, F); vi, sd, tri = split_planar(V0, F)
    def ruv(vi, sd, front): u = np.where(sd == 1, 1, 0); x = (V0[vi, 0] + .85) / 1.7; y = 1 - (V0[vi, 1] - .05) / 1.51; f_ = touv(np.stack([x, 1 - y], 1), front); b_ = touv(np.stack([x, 1 - y], 1), 'robe_back' if front == 'robe_front' else front); return np.where(u[:, None] == 1, b_, f_)
    Wh = w
    add(f'{bn}.robe', PV[vi], N[vi], ruv(vi, sd, 'robe_plain' if fem else 'robe_front'), tri, w[vi], 'cloth', L=[3400, 1000, 260]); skinpart(f'{bn}.arms.robe', B, upper, PV, F, reach=.12, L=[1500, 380, 100]); skinpart(f'{bn}.legs.robe', B, lower, PV, F, reach=.4, L=[300, 100, 40])
    if fem:  # long skirt: the robe from the waist down, worn under a blouse
        a, b_, w_, V0_ = clip(PV, F, B.J[1][1] + .10 - PV[:, 1], w, V0); keep = np.abs(a[:, 0]) < .34; b_ = b_[keep[b_].all(1)]; hold = V0; V0 = V0_; k2 = Wg[:, :1]
        arm = w_[:, 6:12].sum(1) > .5; b_ = b_[~arm[b_].any(1)]; w_ = w_.copy(); w_[:, 6:12] = 0; w_ /= np.maximum(w_.sum(1, keepdims=True), 1e-6); n_ = normals(a, b_); vi, sd, tri = split_planar(V0, b_); add(f'{bn}.bot.skirt', a[vi], n_[vi], ruv(vi, sd, 'robe_plain'), tri, w_[vi], 'cloth', L=[1500, 420, 140]); skinpart(f'{bn}.legs.skirt', B, lower, a, b_, reach=.4, L=[300, 100, 40]); V0 = hold


    return parts, bn, B, m, mb
def patchpart(name, B, V, N, mask, off, kind, L, thr=.02):
    """a shell lifted off the skin where mask > 0 (beards, moustaches)"""
    sel = (mask[FV] > thr).any(1); u = np.unique(FV[sel]); F = np.searchsorted(u, FV[sel]); tri = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); a = mask[u]
    P = V[u] + N[u] * (.0008 + off * a)[:, None]; uv = np.stack([(np.arctan2(V[u, 0], V[u, 2] - B.J[5][2]) * .1 / .045) % 1 * 0 + .5 + V[u, 0] * 3.4 + V[u, 2] * 1.6, .5 + (V[u, 1] - V[u, 1].mean()) * 4.2], 1); add(name, P, N[u], touv(uv, 'beard'), tri, Wg[u], kind, alpha=np.clip(a * 1.35, 0, 1), L=L)
HEADFACES = FV[ISHEAD]; hidx = np.unique(HEADFACES)
eyec, lashc = Clo.get('eyes/low-poly/low-poly'), Clo.get('eyelashes/eyelashes01/eyelashes01')
def head_job(job):
    global parts; parts = []; hi, (bn, sk, race, ext, hairs, brow) = job
    B, m = bodies[bn]; fem = m['g'] == 'female'; m2 = dict(m); m2['extra'] = {**m.get('extra', {}), **ext}; v = human(race=race, **m2)
    ring = np.unique(FV[ISHEAD & (fc[:, 1] < 6.0)]); d = v - B.v; d -= d[ring].mean(0); mk = headY(BC)[:, None]; hv = B.v + d * mk * (np.abs(BC[:, 0:1]) < 1.6)
    H = Body.__new__(Body); H.__dict__.update(B.__dict__); H.v = hv; V = B.pose(hv, Wm); N = normals(V, FV); full = B.nrm.copy(); N = np.where(mk > 0, N, full); J = B.J.copy()
    ey = lambda a, b: (V[a:b].min(0) + V[a:b].max(0)) / 2
    eL, eR = ey(14598, 14670), ey(14670, 14742); nose = V[hidx][np.argmax(V[hidx, 2])]; topy = V[hidx, 1].max(); ear = V[hidx][np.abs(V[hidx, 1] - eL[1]) < .03]; name = f'h{hi}'
    mh = (dict(name=name, body=bn, skin=sk, hair=[h for h in hairs if h != 'hijab'], hijab='hijab' in hairs or fem, fem=fem, eyeL=eL.round(4).tolist(), eyeR=eR.round(4).tolist(), nose=nose.round(4).tolist(), top=round(float(topy), 4), ear=round(float(np.abs(ear[:, 0]).max()), 4)))
    vi, tri, v2, n2, uv, w2 = unify(FV[ISHEAD], FT[ISHEAD], V, N, UV, Wg); add(name + '.face', v2, n2, skinuv(uv, 'h'), tri, w2, 'skin', L=[4200, 900, 170])
    def fit(c, rect, nm_, kind, L):
        P = c.fit(hv); w53 = c.weights(Wm); p = B.pose(P, w53); n = normals(p, c.F); vi, tri, v2, n2, uv, w2 = unify(c.F, c.FT, p, n, c.UV, c.weights(Wg)); add(nm_, v2, n2, touv(uv, rect), tri, w2, kind, L=L); return p
    fit(eyec, 'eye', name + '.eyes', 'eye', [200, 90, 0]); fit(Clo.get(f'eyebrows/{BROWS[brow]}/{BROWS[brow]}'), BROWS[brow], name + '.brows', 'hair', [200, 60, 24]); fit(lashc, 'lash', name + '.lash', 'hair', [240, 0, 0])
    for h in hairs:
        if h != 'hijab': fit(Clo.get(f'hair/{h}/{h}'), 'hair_' + h, f'{name}.hair.{h}', 'hair', [2600, 800, 260])
    if not fem: patchpart(name + '.beard', B, V, N, np.maximum(beardfn(BC), moustfn(BC)), .0042, 'hair', [900, 200, 60]); patchpart(name + '.moustache', B, V, N, moustfn(BC), .0055, 'hair', [200, 60, 20])
    # caps: the scalp above a tilted line, lifted and smoothed
    c0 = np.array([0, eL[1], B.J[5][2]]); sc = V[hidx]
    if not fem or True:
        for cn, tilt, line, off in (('taqiyah', -.16, .050, .010), ('cap', .02, .038, .017)):
            HT = np.concatenate([FV[ISHEAD][:, [0, 1, 2]], FV[ISHEAD][:, [0, 2, 3]]]); ff = V[:, 1] - (eL[1] + line + (V[:, 2] - c0[2]) * tilt)
            u = np.unique(HT); F = np.searchsorted(u, HT); P = V[u] + N[u] * off; P[:, 1] += .004; P, F, w = clip(P, F, ff[u], Wg[u]); P, F = P, F; keep = biggest(P, F); idx = cKDTree(P).query(keep[0])[1]; w = w[idx]; P, F = keep
            bd = np.zeros(len(P), bool); bd[[i for e in edges(F) for i in e]] = True; P = smooth(P, F, 10, .6, bd); ctr = P[bd].mean(0) if bd.any() else c0
            if cn == 'taqiyah': up = np.clip((P[:, 1] - ctr[1]) / .05, 0, 1); rad = P[:, [0, 2]] - ctr[[0, 2]]; P[:, 1] = np.where(P[:, 1] > ctr[1] + .062, ctr[1] + .062 + (P[:, 1] - ctr[1] - .062) * .4, P[:, 1])
            w = np.zeros_like(w); w[:, 5] = 1; P, F, w = hemmed(P, F, w, lambda p: (ctr - p) * .10); n = normals(P, F); uv = np.stack([.5 + (P[:, 0]) * 2.2, .5 + (P[:, 1] + P[:, 2] - ctr[1]) * 1.6], 1)
            add(f'{name}.{cn}', P, n, touv(uv, 'robe_plain'), F, w, 'cloth', L=[600, 240, 90])
    if fem:  # headscarf: a shell round scalp, jaw and neck that drapes on the shoulders, open at the face
        A = V; ids = np.unique(FV); P = A[ids]; y = P[:, 1]; hm = Wg[ids][:, [4, 5, 18, 19]].sum(1); sh_ = B.J[6][1]; useit = (y > sh_ - .12) & (Wg[ids][:, 7:9].sum(1) + Wg[ids][:, 10:12].sum(1) < .05) & (np.abs(P[:, 0]) < .155); P = P[useit]; hm = hm[useit]
        fs_ = FV[np.isin(FV, ids[useit]).all(1)]; hw = Wg[:, [4, 5, 18, 19]].sum(1); PD = np.concatenate([P, A[fs_].mean(1), A[fs_[:, :2]].mean(1), A[fs_[:, 1:3]].mean(1), A[fs_[:, 2:]].mean(1)]); hm = np.concatenate([hm, hw[fs_].mean(1), hw[fs_[:, :2]].mean(1), hw[fs_[:, 1:3]].mean(1), hw[fs_[:, 2:]].mean(1)]); P0 = P
        kd = cKDTree(PD); kd0 = cKDTree(P0); h_ = .0065; lo = np.array([-.24, sh_ - .12, -.24]); hi_ = np.array([.24, topy + .06, .26]); g, X = field(lo, hi_, h_); dist, ni = kd.query(X, distance_upper_bound=.09, workers=-1); ok = np.isfinite(dist); hh = np.where(ok, hm[np.minimum(ni, len(hm) - 1)], 0)
        ny = B.J[4][1]; back = np.clip((c0[2] - X[:, 2]) / .08, 0, 1); neckb = np.exp(-((X[:, 1] - ny - .02) / .05) ** 2); thick = .010 + .010 * back * hh + .040 * (1 - hh); ang = np.arctan2(X[:, 0], X[:, 2] - c0[2]); fold = np.clip((ny + .05 - X[:, 1]) / .12, 0, 1); wv = np.sin(ang * 5 + X[:, 1] * 34) + .6 * np.sin(ang * 9 - X[:, 1] * 22 + 1); thick = thick + fold * .0035 * wv
        f = np.where(ok, dist, .09) - thick
        # cloth hangs from the jaw to the collarbones instead of following the neck
        chin = V[hidx][np.argmin(np.abs(BC[hidx, 0]) * 9 + np.abs(BC[hidx, 1] - 6.12) + (BC[hidx, 2] < 1) * 9)]; q = np.clip((chin[1] + .012 - X[:, 1]) / (chin[1] - sh_), 0, 1.2); cz = c0[2] + .012 - .012 * q; rx = .074 + .062 * q ** 1.25; rz = (chin[2] - cz) * .93 + .030 * q
        cone = (np.hypot(X[:, 0] / rx, (X[:, 2] - cz) / rz) - 1) * rx * .8 - .0035 * wv * np.clip(q * 2, 0, 1); cone = np.maximum(cone, X[:, 1] - chin[1] - .012); k = .022; hq = np.clip(.5 + .5 * (f - cone) / k, 0, 1); f = f * (1 - hq) + cone * hq - k * hq * (1 - hq)
        solid = (np.sqrt((X[:, 0] / .066) ** 2 + ((X[:, 1] - topy + .100) / .098) ** 2 + ((X[:, 2] - c0[2]) / .085) ** 2) - 1) * .07; f = np.minimum(f, solid)
        HV, HFc = iso(f, g, h_, lo, 1.7); HV, HFc = biggest(HV, HFc); HV = smooth(HV, HFc, 6)
        n = normals(HV, HFc); HFc = outward(HV, HFc, kd)
        fcx = np.array([0, (eL[1] + V[hidx][np.argmax(V[hidx, 2]), 1]) / 2 - .012, 0]); fe = np.where(HV[:, 2] > c0[2] + .015, ((HV[:, 0] / .066) ** 2 + ((HV[:, 1] - fcx[1]) / np.where(HV[:, 1] > fcx[1], .080, .079)) ** 2) - 1, 1.); HV, HFc = clip(HV, HFc, fe)
        rr = np.hypot(HV[:, 0] / 1.15, HV[:, 2] - B.J[4][2]); HV, HFc = clip(HV, HFc, HV[:, 1] - (sh_ - .045 - .055 * np.clip(HV[:, 2] / .1, 0, 1) * (1 - np.abs(HV[:, 0]) / .16) + .5 * np.clip(np.abs(HV[:, 0]) - .10, 0, 1)))
        HV, HFc = biggest(HV, HFc); dd, i4 = kd0.query(HV, k=5); w = 1 / (dd + .01) ** 2; w /= w.sum(1, keepdims=True); w = (Wg[ids][useit][i4] * w[..., None]).sum(1); w[:, 5] += w[:, 18] + w[:, 19]; w[:, 18:] = 0; w[:, 3] += w[:, 6] + w[:, 9]; w[:, 6:12] = 0; w /= w.sum(1, keepdims=True)
        nn = normals(HV, HFc); face_c = np.array([0, fcx[1], c0[2] + .02]); H2, F2, w2 = hemmed(HV, HFc, w, lambda p: np.where((p[:, 1] > sh_ + .035)[:, None], (face_c - p) * .10, (np.array([0, sh_, c0[2]]) - p) * np.array([.06, 0, .06]))); n = normals(H2, F2); vi, sd, tri = split_planar(H2, F2); uv = np.stack([.5 + H2[vi, 0] * 1.8 + H2[vi, 2] * .4, .5 + (H2[vi, 1] - ny) * 1.8], 1); add(name + '.hijab', H2[vi], n[vi], touv(uv, 'robe_plain'), tri, w2[vi], 'cloth', L=[2200, 700, 200])
        skinpart(name + '.faceh', B, HEADFACES, H2, F2, reach=.05, uvreg='h', L=[3000, 700, 130], V=V, N=N)
    print(name, bn)


    return parts, mh
import multiprocessing as mp
ctx = mp.get_context('fork'); allp = []
with ctx.Pool(4) as pool:
    for p, bn, B, m, mb in pool.map(body_job, CASTS, 1): allp += p; bodies[bn] = (B, m); meta['bodies'].append(mb)
with ctx.Pool(4) as pool:
    for p, mh in pool.map(head_job, list(enumerate(HEADS)), 1): allp += p; meta['heads'].append(mh)
parts = allp

# ---------- write ----------
blob = bytearray(); idx = []
def w_(a):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return o
for p in parts:
    e = dict(name=p['name'], kind=p['kind'], nv=len(p['V']), nf=len(p['F']), lod=p['lod']); 
    for k in ('V', 'N', 'uv', 'F', 'J', 'W', 'alpha'): e[k] = w_(p[k])
    idx.append(e)
meta['tee'] = {k: rects['tee_' + k] for k in ('plain', 'stripe', 'foot', 'plaid')}; meta['size'] = AW; meta['parts'] = idx
json.dump(meta, open(OUT + 'raw.json', 'w')); open(OUT + 'raw.bin', 'wb').write(blob); print(len(parts), 'parts', len(blob) // 1024, 'KB')
