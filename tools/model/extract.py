# 모델 세션의 중간 결과를 읽어 게임 부품으로 나누고 뼈 무게를 매긴다(원본 폴더는 읽기만 한다).
# 쓰는 법: <시안>/_build/.venv 의 파이썬으로 `python -B tools/model/extract.py <시안 폴더>`, 이어서 `node tools/model/pack.mjs`
import sys, os, json, pickle, shutil
import numpy as np
from PIL import Image
SRC = sys.argv[1]; OUT = 'model_src/'; SNAP = OUT + 'snap/'
os.makedirs(SNAP, exist_ok=True)
if '--keep' not in sys.argv:
    for f in ('meshes.pkl', 'addons.pkl'): shutil.copy2(f'{SRC}/_build/{f}', SNAP)
    for f in ('Friend_Neutral_BaseColor', 'Friend_Joy_BaseColor', 'Friend_Sad_BaseColor', 'Friend_Wardrobe_BaseColor'): shutil.copy2(f'{SRC}/전신_v2/03_UV/{f}.png', SNAP)
    shutil.copy2(f'{SRC}/_build/patches.json', SNAP)
S = 1.77 / 872
pos = lambda v: np.stack([v[:, 0] * S, (884 - v[:, 2]) * S, -v[:, 1] * S], 1)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# 관절(원본 좌표: 오른쪽, 뒤, 아래). 게임의 runner.js 와 같은 값이어야 하므로 pack 이 json 으로 넘긴다
J = dict(P=(0, 0, 448), N=(0, 2, 172), H=(0, -8, 84), s=(80, 1, 196), e=(121, 3, 342), h=(139.5, -9, 474), p=(44, 0, 448), k=(55, 2, 648), a=(66, 4, 838))
SPINE = [0, 1, 2, 3, 4, 5]; HEAD = 6
ARM = {'L': 7, 'R': 12}; HAND = {'L': 17, 'R': 18}; LEG = {'L': 19, 'R': 24}; FOOT = {'L': 29, 'R': 30}

def chain(base, t, n):  # 마디 n 개 사이를 부드럽게 잇는다
    f = np.clip(t, 0, 1) * (n - 1); i = np.minimum(n - 2, np.floor(f).astype(int)); k = f - i
    return [(base + i, 1 - k), (base + i + 1, k)]
def limb(v, side, a, b, c):  # 어깨-팔꿈치-손목 처럼 두 토막을 따라간 정도
    sg = 1 if side == 'L' else -1; q = v * [sg, 1, 1]; A, B, C = (np.array(J[x], float) for x in (a, b, c))
    L1, L2 = np.linalg.norm(B - A), np.linalg.norm(C - B); d1, d2 = (B - A) / L1, (C - B) / L2
    t1, t2 = (q - A) @ d1, (q - B) @ d2; bis = (q - B) @ ((d1 + d2) / np.linalg.norm(d1 + d2))
    return np.where(bis < 0, np.clip(t1, 0, L1) / L1 * 0.5, 0.5 + np.clip(t2, 0, L2) / L2 * 0.5)
def spine_t(z): return (J['P'][2] - z) / (J['P'][2] - J['N'][2])
def weights(name, rig, v):
    W = np.zeros((len(v), 31)); r = np.arange(len(v)); x, y, z = v.T
    def add(pairs, k=1.0):
        for i, w in pairs: np.add.at(W, (r, np.broadcast_to(i, len(v))), w * k)
    side = rig[-1] if '.' in rig else None
    if rig == 'head': W[:, HEAD] = 1
    elif rig == 'neck':
        k = sm(172, 116, z); add([(HEAD, 1.0)], k); add([(SPINE[5], 1.0)], 1 - k)
    elif rig.startswith('hand'): W[:, HAND[side]] = 1
    elif rig.startswith('foot'): W[:, FOOT[side]] = 1
    elif rig.startswith('arm'):
        t = limb(v, side, 's', 'e', 'h'); k = sm(0.2, 0.0, t) * 0.55 * sm(128, 84, np.abs(x))
        add(chain(ARM[side], t, 5), 1 - k); add(chain(0, spine_t(z), 6), k)
        if name.startswith('Polo.Stripe'):  # 어깨를 타고 넘는 줄은 몸통 쪽 끝이 몸통을 따라간다
            W[:] = 0; k = sm(98, 62, np.abs(x)); add(chain(ARM[side], t, 5), 1 - k); add(chain(0, spine_t(z), 6), k)
    else:
        # 가운데 선에서는 양쪽 다리를 반씩 따라가 이음매가 벌어지지 않는다
        both = [(sd, 0.5 + 0.5 * sg * np.sign(x) * sm(0, 26, np.abs(x))) for sd, sg in (('L', 1), ('R', -1))]
        k = np.zeros(len(v))
        if rig == 'pelvis' or rig.startswith('leg'): kl = sm(462, 612, z) * (0.55 + 0.45 * sm(0, 40, np.abs(x)))
        else:
            k = sm(58, 104, np.abs(x)) * sm(300, 215, z) * 0.62; kl = sm(420, 482, z) * 0.16
        add(chain(0, spine_t(z), 6), 1 - k - kl)
        for sd, sg in (('L', 1), ('R', -1)): add(chain(ARM[sd], limb(v, sd, 's', 'e', 'h'), 5), k * (x * sg >= 0))
        for sd, sh in both: add(chain(LEG[sd], limb(np.column_stack([np.where(x * (1 if sd == 'L' else -1) > 0, x, 0), y, z]), sd, 'p', 'k', 'a'), 5), kl * sh)
    # 큰 것 넷만 남긴다
    top = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, top, 1); w /= w.sum(1, keepdims=True)
    return top.astype(np.uint8), np.round(w * 255).astype(np.uint8)

def slot(m):
    n, r = m['name'], m['rig']
    if n == 'Face': return 'face'
    if n.startswith(('Ear', 'Eye', 'Smile')): return 'headbits'
    if n.startswith('Specs.Lens'): return 'lens'
    if n.startswith('Specs'): return 'glasses'
    if n.startswith('Hair'): return 'groom'
    if n.startswith('Parted'): return 'parted'
    if n.startswith('Pony'): return 'pony'
    if n.startswith(('Polo', 'Arm.')): return 'polo'
    if r.startswith(('leg', 'foot', 'hand')) or r in ('neck', 'pelvis'): return 'base'
    return 'hoodie'
# 물들이는 자리: 1 머리카락, 2 윗옷 천, 3 출렁이는 꽁지, 0 그대로
def dye(m):
    if m['name'].startswith(('Pony.Tail', 'Pony.Lock')): return 3  # 묶은 꽁지는 출렁인다
    if m['mat'] in ('Hair', 'Parted', 'Tail', 'TailHair'): return 1
    if slot(m) in ('hoodie', 'polo') and m['mat'] in ('Cotton', 'Rib', 'Seam', 'Polo', 'PoloRib'): return 2
    return 0
acc = {}
for f in ('meshes.pkl', 'addons.pkl'):
    for m in pickle.load(open(SNAP + f, 'rb'))[0]: acc.setdefault(slot(m), []).append(m)
info = {'joints': {k: pos(np.array([v], float))[0].round(5).tolist() for k, v in J.items()}, 'slots': {}}
for name, ls in acc.items():
    P, N, U, M1, M2, BI, BW, D, R, F, part = [], [], [], [], [], [], [], [], [], [], []; off = 0
    for pi, m in enumerate(ls):
        v = m['v'].astype(float); f = m['f'][:, ::-1]; uv = m['uv'][:, ::-1].reshape(-1, 2)
        tri = f if f.shape[1] == 3 else np.vstack([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
        cid = np.arange(f.size).reshape(f.shape); ctri = cid if f.shape[1] == 3 else np.vstack([cid[:, [0, 1, 2]], cid[:, [0, 2, 3]]])
        def normal(q):
            q = pos(q); c = np.cross(q[tri[:, 1]] - q[tri[:, 0]], q[tri[:, 2]] - q[tri[:, 0]]); n = np.zeros_like(q)
            for k in range(3): np.add.at(n, tri[:, k], c)
            return n / np.maximum(1e-12, np.linalg.norm(n, axis=1, keepdims=True))
        n = normal(v)
        # 꼭짓점과 UV 가 같은 모서리끼리 묶는다
        key = np.column_stack([f.reshape(-1), np.round(uv * 65535).astype(int)]); uq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = uq[:, 0]
        P.append(pos(v)[vi]); N.append(n[vi]); U.append(uv[first]); mor = m['morphs'] or [v, v]
        M1.append((pos(mor[0].astype(float)) - pos(v))[vi]); M2.append((pos(mor[1].astype(float)) - pos(v))[vi])
        bi, bw = weights(m['name'], m['rig'], v); BI.append(bi[vi]); BW.append(bw[vi])
        D.append(np.full(len(vi), dye(m))); part.append(np.full(len(ctri), pi)); F.append(inv.reshape(-1)[ctri] + off); off += len(vi)
    arr = dict(P=np.vstack(P).astype('f4'), N=np.vstack(N).astype('f4'), U=np.vstack(U).astype('f4'), A=np.vstack(M1).astype('f4'), B=np.vstack(M2).astype('f4'), BI=np.vstack(BI), BW=np.vstack(BW), D=np.concatenate(D).astype('u1'), F=np.vstack(F).astype('u4'))
    for k, a in arr.items(): np.ascontiguousarray(a).tofile(f'{OUT}{name}.{k}')
    info['slots'][name] = dict(verts=len(arr['P']), tris=len(arr['F']))
    print(name, info['slots'][name])
info['face'] = next(r for n, r, _ in json.load(open(SNAP + 'patches.json', encoding='utf-8')) if n == 'Face')
json.dump(info, open(OUT + 'info.json', 'w'))
# 그림: 얼굴 셋과 옷감 둘. 얼굴의 알파에는 짧은 머리 자리(물들일 곳)를 적는다
Image.MAX_IMAGE_PIXELS = None
x, y, w, h = info['face']
for m in ('Neutral', 'Joy', 'Sad'):
    im = Image.open(f'{SNAP}Friend_{m}_BaseColor.png').convert('RGB')
    if m == 'Neutral': im.resize((2048, 2048), Image.LANCZOS).save(OUT + 'base.png')
    c = im.crop((x, y, x + w, y + h)).resize((1536, 700), Image.LANCZOS); a = np.asarray(c).astype(float); lum = a @ [0.3, 0.59, 0.11]
    v, u = np.mgrid[0:700, 0:1536]; u = np.abs(u / 1535 - 0.5) * 2; v = v / 699
    zone = np.maximum(sm(0.36, 0.26, v), sm(0.5, 0.56, u) * sm(0.86, 0.74, v))
    hair = zone * sm(132, 88, lum)
    Image.fromarray(np.dstack([a, 255 - hair * 127]).round().astype('uint8'), 'RGBA').save(f'{OUT}face_{m.lower()}.png')
# 옆 반 선수의 얼굴: 누구인지 모르게 흐리고 흰 마스크를 씌운다
from PIL import ImageDraw, ImageFilter
r = Image.open(OUT + 'face_neutral.png').resize((512, 234), Image.LANCZOS); al = r.getchannel('A'); r = r.convert('RGB').filter(ImageFilter.GaussianBlur(5))
mask = Image.new('L', (512, 234), 0); ImageDraw.Draw(mask).polygon([(256, 124), (292, 134), (336, 142), (330, 196), (300, 226), (212, 226), (182, 196), (176, 142), (220, 134)], fill=255)
r.paste((236, 240, 244), mask=mask.filter(ImageFilter.GaussianBlur(1.5))); r.putalpha(al); r.save(OUT + 'face_rival.png')
Image.open(SNAP + 'Friend_Wardrobe_BaseColor.png').convert('RGB').resize((2048, 2048), Image.LANCZOS).save(OUT + 'ward.png')
