# Junta o que o assar.py gravou e gera os arquivos leves que o site baixa (assets/quarto/).
# python3 empacotar.py <pasta assada> <pasta dos modelos> <pasta do site> [luz|malha|cor]   (sem etapa = todas)
#
# luz-a/b/c.avif : 9 canais de luz (3 por imagem). Metade de cima = casca, metade de baixo = móveis. Valor = (luz / max) ^ (1/2)
# cor.webp       : cor dos móveis        piso/reboco/nogueira/quadros.webp : texturas da casca
# quarto.bin     : malhas em números inteiros + gzip (o navegador descompacta sozinho, sem biblioteca)

import sys, os, json, gzip, shutil, subprocess, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

SRC, PH, SITE = sys.argv[1:4]
STEP = sys.argv[4] if len(sys.argv) > 4 else 'tudo'
do = lambda n: STEP in (n, 'tudo')
OUT = os.path.join(SITE, 'assets/quarto'); os.makedirs(OUT, exist_ok=True)
SWATCHES = [('preto', '#17181d'), ('cortina', '#7d78a8'), ('faixa', '#6d5fb0'), ('rodape', '#cfcadf'), ('moldura', '#d9d4cb')]
CH = [('sol', 'amb', 'globo'), ('led1', 'tv', 'pc'), ('monitores', 'luminaria', 'led2')]

# ---------- Mapas de luz ----------
def load(g, n):
    f = f'{SRC}/luz_{g}_{n}.npy'
    if not os.path.exists(f): return np.zeros((2048, 2048), np.float32)  # teste rápido: só a luz ambiente foi gravada
    return np.load(f).astype(np.float32).mean(-1)[::-1]
def denoise(a, r=1):
    """Tira o chuvisco sem borrar sombra: média só entre vizinhos parecidos."""
    acc = a.copy() * 1.0; w = np.ones_like(a)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx == dy == 0: continue
            b = np.roll(a, (dy, dx), (0, 1)); k = np.exp(-((b - a) ** 2) / (2 * (0.10 * a + 0.004) ** 2)); acc += b * k; w += k
    return acc / w
maxes = {}
def shrink(a, s):
    k = a.shape[0] // s; return a.reshape(s, k, s, k).mean((1, 3)) if k > 1 else a
def write(size, suffix, crfs):
    for f, trio, crf in zip('abc', CH, crfs):
        im = np.zeros((size * 2, size, 3), np.uint8)
        for c, g in enumerate(trio):
            pair = [denoise(load(g, n), 2) for n in ('casca', 'moveis')]
            mx = maxes.setdefault(g, max(1e-4, float(max(np.percentile(p, 99.93) for p in pair))))
            a = np.concatenate([shrink(p, size) for p in pair], 0)
            im[..., c] = np.clip(np.sqrt(np.clip(a / mx, 0, 1)) * 255 + 0.5, 0, 255)
        with tempfile.TemporaryDirectory() as t:
            Image.fromarray(im).save(t + '/i.png')
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', t + '/i.png', '-frames:v', '1', '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', str(crf), '-b:v', '0', '-cpu-used', '6', '-row-mt', '1',
                            '-pix_fmt', 'gbrp', '-color_range', 'pc', t + '/o.avif'], check=True)
            shutil.copy(t + '/o.avif', f'{OUT}/luz-{f}{suffix}.tmp'); os.replace(f'{OUT}/luz-{f}{suffix}.tmp', f'{OUT}/luz-{f}{suffix}.avif')
if do('luz'):
    write(2048, '', (33, 30, 30))
    if not os.environ.get('RAPIDO'): write(1024, '-p', (30, 27, 27))
    json.dump(maxes, open(f'{SRC}/max.json', 'w'))

# ---------- Texturas de cor ----------
def cores():
    def webp(im, name, q): im.convert('RGB').save(f'{OUT}/{name}.webp', quality=q, method=6)
    a = Image.open(f'{SRC}/albedo.png').convert('RGB'); webp(a, 'cor', 70); webp(a.resize((2048, 2048), Image.LANCZOS), 'cor-p', 74)
    def tile(folder, size, sat=1.0, val=1.0, tint=None):
        a = np.asarray(Image.open(f'{PH}/{folder}/Diffuse.jpg').convert('RGB').resize((size, size), Image.LANCZOS)).astype(np.float32) / 255
        a = a ** 2.2; g = a.mean(-1, keepdims=True); a = (g + (a - g) * sat) * val
        if tint: a = a * (np.array([int(tint[i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2)
        return Image.fromarray((np.clip(a, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
    webp(tile('herringbone_parquet', 1024, 0.95, 0.95), 'piso', 78)
    webp(tile('black_walnut_veneer_01', 512, 1.05, 1.05), 'nogueira', 76)
    webp(tile('painted_plaster_wall', 512, 0.25, 1.35, '#8a86c0'), 'reboco', 72)

    webp(tile('curly_teddy_natural', 512, 0.4, 1.15, '#cfc6e8'), 'tapete', 74)

    # Quadros: panda, Mike on Mars e um trecho de código (numa imagem só)
    q = Image.new('RGB', (1024, 512), '#15131f'); d = ImageDraw.Draw(q)
    q.paste(Image.open(f'{SITE}/assets/games/debugando-tile.jpg').resize((512, 512), Image.LANCZOS), (0, 0))
    q.paste(Image.open(f'{SITE}/assets/games/mars-tile.jpg').resize((300, 300), Image.LANCZOS), (512, 0))
    try: F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 25)
    except OSError: F = ImageFont.load_default()
    for i, (t, c) in enumerate((('while (vivo) {', '#50fa7b'), ('  codar();', '#f8f8f2'), ('  explicar();', '#f8f8f2'), ('}', '#50fa7b'))): d.text((536, 330 + i * 38), t, fill=c, font=F)
    for i, (_, c) in enumerate(SWATCHES): d.rectangle([840, i * 64, 1023, i * 64 + 63], fill=c)   # cores lisas
    webp(q, 'quadros', 82)
if do('cor'): cores()
if not do('malha'): sys.exit()
maxes = json.load(open(f'{SRC}/max.json'))

# ---------- Malhas ----------
D = np.load(f'{SRC}/malhas.npz', allow_pickle=False); S = json.load(open(f'{SRC}/sondas.json'))
blob, head = [], {'malhas': {}}; off = 0
def push(a):
    global off
    b = a.tobytes(); pad = -len(b) % 4; blob.append(b + b'\0' * pad); r = off; off += len(b) + pad; return r
def packed(a, bytes_):
    """Diferença pro anterior em zigue-zague, com os bytes baixos e altos separados: comprime bem melhor."""
    a = a.reshape(len(a), -1).astype(np.int64); d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64))
    half = 1 << (8 * bytes_ - 1); d = (d + half) % (2 * half) - half      # dá a volta em vez de estourar
    z = ((d << 1) ^ (d >> 63)).reshape(-1)
    return np.concatenate([((z >> (8 * b)) & 255).astype(np.uint8) for b in range(bytes_)])
def encode(name, v, tri, groups, layout):
    """layout: lista (atributo, colunas, tipo). Une vértices iguais e guarda índices."""
    q = []; meta = {}; c = 0
    for attr, n, kind in layout:
        a = v[:, c:c + n]; c += n
        if kind == 'pos' or kind == 'uv':
            mn, mx = a.min(0), a.max(0); s = np.maximum(mx - mn, 1e-9) if kind == 'uv' else np.full(n, max((mx - mn).max(), 1e-9)); Q = 16383 if kind == 'pos' else 8191; q.append(np.round((a - mn) / s * Q).astype(np.uint16)); meta[attr] = dict(n=n, t='q', q=Q, min=mn.tolist(), esc=s.tolist())
        elif kind == 'nor': q.append((np.round(a * 127).astype(np.int8).astype(np.uint16) & 255)); meta[attr] = dict(n=n, t='i8')
        elif kind == 'cor': q.append(np.round(np.clip(a, 0, 1) ** (1 / 2.2) * 255).astype(np.uint16)); meta[attr] = dict(n=n, t='u8')
    allq = np.concatenate(q, 1); uq, inv = np.unique(allq, axis=0, return_inverse=True); inv = inv.reshape(-1); idx = inv[tri]
    order = np.argsort(groups, kind='stable'); idx = idx[order]; groups = groups[order]
    # numera os vértices na ordem em que aparecem (cache da placa e compressão melhores)
    flat = idx.reshape(-1); _, first = np.unique(flat, return_index=True); seq = flat[np.sort(first)]; new = np.empty(len(uq), np.int64); new[seq] = np.arange(len(seq)); uq = uq[seq]; idx = new[idx]
    c = 0
    for attr, n, kind in layout:
        a = uq[:, c:c + n]; c += n; m = meta[attr]; m['o'] = push(packed(a, 2 if m['t'] == 'q' else 1))
    small = len(uq) < 65536
    head['malhas'][name] = dict(v=len(uq), i=int(idx.size), it='u16' if small else 'u32', io=push(packed(idx.reshape(-1), 2 if small else 4)), at=meta,
                                gr=[[int(g), int((groups == g).argmax()) * 3, int((groups == g).sum()) * 3] for g in np.unique(groups)])

# casca: 5 grupos (piso, reboco, nogueira, quadros e cores lisas, tapete); a UV repetida sai da posição no quarto
v, t, m, names = D['casca_v'], D['casca_t'], D['casca_m'], list(D['casca_n'])
pos, orig, lm, nor = v[:, :3], v[:, 3:5], v[:, 5:7], v[:, 7:10]
g = np.array([{'piso': 0, 'reboco': 1, 'nogueira': 2, 'tapete': 4}.get(names[k], 3) for k in m]); uv = np.zeros((len(v), 2), np.float32)
rect = {'arte_panda': (0, 0, .5, 1), 'arte_mars': (.5, 1 - 300 / 512, 300 / 1024, 300 / 512), 'arte_codigo': (.5, 0, 300 / 1024, 212 / 512)}
ax = np.abs(nor).argmax(1)
for k, tr in zip(m, t):
    n = names[k]; p = pos[tr]; a = ax[tr[0]]
    if n in rect: x, y, w, h = rect[n]; uv[tr] = orig[tr] * (w, h) + (x, y); continue
    sw = [i for i, (k_, _) in enumerate(SWATCHES) if k_ == n]
    if sw: uv[tr] = (932 / 1024, 1 - (sw[0] * 64 + 32) / 512); continue
    s = {'piso': 1.6, 'reboco': 2.0, 'nogueira': 1.4, 'tapete': 0.7}[n]
    if n == 'nogueira':
        shift = np.floor(p[:, 0].mean() * 23) * 0.37   # cada ripa pega um pedaço diferente da madeira
        uv[tr] = (np.stack([p[:, 1], p[:, 0] + shift], 1) if a == 2 else np.stack([p[:, 0], p[:, 2]], 1) if a == 1 else np.stack([p[:, 1] if np.ptp(p[:, 1]) > .3 else p[:, 2], p[:, 2] + shift], 1)) / s
    else: uv[tr] = (np.stack([p[:, 0], p[:, 2]], 1) if a == 1 else np.stack([p[:, 0], p[:, 1]], 1) if a == 2 else np.stack([p[:, 2], p[:, 1]], 1)) / s
encode('casca', np.concatenate([pos, uv, lm, nor], 1), t, g, [('position', 3, 'pos'), ('uv', 2, 'uv'), ('uv1', 2, 'uv'), ('normal', 3, 'nor')])
v = D['moveis_v']; encode('moveis', np.concatenate([v[:, :5]], 1), D['moveis_t'], np.zeros(len(D['moveis_t']), int), [('position', 3, 'pos'), ('uv', 2, 'uv')])
for k in [k[:-2] for k in D.files if k.startswith('b_') and k.endswith('_v')]:
    encode(k[2:].replace('.', '_'), D[k + '_v'], D[k + '_t'], np.zeros(len(D[k + '_t']), int), [('position', 3, 'pos')])
head.update(luzMax=maxes, canais=CH, **{k: S[k] for k in ('sondas', 'info', 'cubo', 'lum', 'reator')})
j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
raw = len(j).to_bytes(4, 'little') + j + b''.join(blob)
open(f'{OUT}/quarto.bin', 'wb').write(gzip.compress(raw, 9, mtime=0))
print('malha crua', len(raw) // 1024, 'KB; max', {k: round(v, 3) for k, v in maxes.items()})
tot = 0
for f in sorted(os.listdir(OUT)): s = os.path.getsize(f'{OUT}/{f}'); print(f'{f:16} {s / 1024:7.1f} KB')
