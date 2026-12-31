"""Capítulos 2 a 12: a cor vem de uma folha PINTADA (a mesma folha de nove cenas, colorida à mão ou por IA) e o traço vem da
gravura. Substitui o mapa região → cor do capítulo 1 (`prepara*.py`, `camadas*.py`).

    python3 pintada.py <capítulo> <folha pintada.png> [cena ...]        (numa pasta com ./pontilha, pts/ e site/pontos/)

A folha pintada pode ter outro tamanho e estar um pouco fora de lugar: cada cena é encaixada na gravura pelo próprio traço. O que a
pintura inventou e a gravura não tem não vira tinta; mancha solta em papel vazio é só um tom leve no chão. `APAGA` tira o que não pode
aparecer. Camadas do arquivo: 0 = o chão e o céu, 1 = as figuras. Também escreve `<capítulo>-medidas.json` (enquadramento de cada cena).
"""
import json, os, struct, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

AQUI = os.path.dirname(os.path.abspath(__file__)); RAIZ = os.path.abspath(os.path.join(AQUI, '../../..'))
W, H = 800, 538
TINTA, COR, CHEIO, CHAO = 0, 1, 2, 3
LETRA = {2: 'd', 3: 'e', 4: 'f', 5: 'g', 6: 'h', 7: 'i', 8: 'j', 9: 'k', 10: 'l', 11: 'm', 12: 'n'}
# (capítulo, cena) → retângulos em pontos da cena, repintados de papel
APAGA = {}
# (capítulo, cena) → pontos dentro de um vão fechado pelo traço que é só papel (entre as pernas da mesa, entre dois corpos)
VAO = {(2, 5): [(644, 222), (560, 235)], (10, 4): [(240, 155), (468, 410), (596, 412), (520, 428)], (10, 5): [(527, 277), (670, 440)], (11, 5): [(284, 345), (508, 330)]}
# (capítulo, cena) → polígonos de pano ou papel branco que o traço não fecha: são figura, e sem bolinha virariam buraco à noite
BRANCO = {(6, 3): [(300, 262, 480, 270, 500, 330, 505, 400, 545, 520, 300, 530, 255, 405, 305, 330)], (11, 7): [(300, 305, 425, 290, 440, 380, 490, 515, 250, 520, 290, 400)], (12, 3): [(110, 175, 225, 170, 190, 372, 112, 372)],
    (8, 7): [(300, 280, 368, 280, 368, 392, 300, 396)], (7, 0): [(130, 395, 700, 395, 770, 510, 20, 505)], (9, 6): [(310, 60, 400, 45, 420, 110, 430, 170, 340, 170, 300, 110)]}
# cenas muito cheias: bolinhas um pouco mais espaçadas, para o arquivo caber em meio mega
ABRE = {(6, 1): 1.07, (6, 2): 1.2, (7, 5): 1.05, (7, 8): 1.06}
def ruido(h, w, s, semente=0):
    r = np.random.RandomState(semente).rand(int(h / s) + 4, int(w / s) + 4); return nd.zoom(r, s, order=3)[:h, :w]
def fbm(h, w, s, k=0): return sum(ruido(h, w, max(2, s / 2 ** i), k + i) * .5 ** (i + 1) for i in range(3)) / .875

def gravura(cap, c):
    f = Image.open(f'{RAIZ}/public/historias/alice-{cap}/cenas.webp').convert('RGBA'); x, y = c % 3 * W, c // 3 * H
    return np.asarray(f.crop((x, y, x + W, y + H))).astype(float)
def tinta_de(a):
    al = a[..., 3] / 255; lum = a[..., :3].mean(2) / 255; lar = (a[..., 0] > 150) & (a[..., 2] < 130) & (a[..., 0] - a[..., 2] > 70)
    return al * (1 - np.clip(lum * 1.15 - .05, 0, 1)) * ~lar, (lar & (al > .4)).astype(float)

def encaixe(alvo, cel):
    """acha escala e deslocamento que põem a célula pintada em cima da gravura, comparando o escuro das duas"""
    esc = lambda im: np.clip((150 - np.asarray(im.convert('L')).astype(float)) / 110, 0, 1)
    A = nd.gaussian_filter(alvo, 2.2); melhor = (-1,)
    def nota(s, passo):
        w, h = round(cel.width * s), round(cel.height * s); B = nd.gaussian_filter(esc(cel.resize((w, h), Image.LANCZOS)), 2.2)
        a = A[::passo, ::passo]; b = B[::passo, ::passo]; F = (a.shape[0] + b.shape[0], a.shape[1] + b.shape[1])
        r = np.fft.irfft2(np.fft.rfft2(a - a.mean(), F) * np.conj(np.fft.rfft2(b - b.mean(), F)), F); i = np.unravel_index(r.argmax(), F)
        dy, dx = [(v - F[k] if v > F[k] // 2 else v) * passo for k, v in enumerate(i)]; return r.max() / (np.sqrt(((b - b.mean()) ** 2).sum()) + 1e-6), s, dx, dy
    s0 = W / cel.width
    for s in np.arange(s0 * .78, s0 * 1.32, s0 * .02): melhor = max(melhor, nota(s, 4))
    for s in np.arange(melhor[1] - s0 * .024, melhor[1] + s0 * .025, s0 * .004): melhor = max(melhor, nota(s, 2))
    _, s, dx, dy = max(nota(s, 1) for s in np.arange(melhor[1] - s0 * .003, melhor[1] + s0 * .0031, s0 * .001))
    q = np.sqrt(((A - A.mean()) ** 2).sum()); return s, dx, dy, melhor[0] / q * (1 if True else 0)

def pintura(cap, c, folha):
    ink, la = tinta_de(gravura(cap, c)); cw, ch = folha.width / 3, folha.height / 3
    cel = folha.crop((round(c % 3 * cw), round(c // 3 * ch), round((c % 3 + 1) * cw), round((c // 3 + 1) * ch)))
    s, dx, dy, q = encaixe(np.clip(ink * 1.2, 0, 1), cel); papel = np.median(np.concatenate([np.asarray(cel)[:6].reshape(-1, 3), np.asarray(cel)[:, :6].reshape(-1, 3)]), 0)
    g = Image.new('RGB', (2 * W, 2 * H), tuple(int(v) for v in papel)); g.paste(cel.resize((round(cel.width * s * 2), round(cel.height * s * 2)), Image.LANCZOS), (round(dx * 2), round(dy * 2)))
    P = np.asarray(g).astype(float)
    for x0, y0, x1, y1 in APAGA.get((cap, c), []): P[y0 * 2:y1 * 2, x0 * 2:x1 * 2] = papel
    return ink, la, P * (255 / np.maximum(papel, 200)), dict(escala=round(float(s), 3), dx=int(dx), dy=int(dy), acerto=round(float(q), 3))

def separa(cap, c, folha):
    """devolve, em 2x: tinta, cor cheia e fundo (máscaras) e a cor de cada ponto"""
    ink, la, P, med = pintura(cap, c, folha); P = np.clip(P, 0, 255); up = lambda m: np.clip(nd.zoom(m, 2, order=3), 0, 1)
    I = up(ink) > .38; h, w = I.shape
    lb, n = nd.label(I); ar = np.bincount(lb.ravel()); I &= ~((ar < 20)[lb])
    # a cor sem o traço: cada ponto claro pega a mediana da vizinhança que não é traço
    escuro = P.mean(2) < 95; val = ~(nd.binary_dilation(I, iterations=1) | escuro); idx = nd.distance_transform_edt(~val, return_distances=False, return_indices=True)
    limpa = P[idx[0], idx[1]]; limpa = np.stack([nd.uniform_filter(limpa[..., k], 5) for k in range(3)], -1); cor = np.where(val[..., None], .35 * P + .65 * limpa, limpa)
    # o tom da tinta: a cor escura que a pintura deu ali; preto puro vira o tom da cor vizinha, escurecido
    it = np.stack([nd.gaussian_filter(np.where(I, P[..., k], 0), 3) / (nd.gaussian_filter(I.astype(float), 3) + 1e-3) for k in range(3)], -1)
    tom = .55 * np.minimum(it, 120) + .45 * limpa * .36; tom = np.where((it.max(-1) > 120)[..., None], it * .8, tom)
    # fechado pelo traço = figura; aberto para fora = chão e céu
    livre = ~nd.binary_dilation(I, iterations=1); lb, n = nd.label(livre); borda = np.unique(np.r_[lb[0], lb[-1], lb[:, 0], lb[:, -1]]); fora = np.isin(lb, borda[borda > 0])
    sat = cor.max(-1) - cor.min(-1); claro = cor.min(-1); tem = (sat > 13) | (claro < 236)
    fechado = ~I & ~fora; ar = np.bincount(lb.ravel()); enorme = (ar > .10 * h * w)[lb]; fechado &= ~(enorme & ~tem)
    for x, y in VAO.get((cap, c), []): perto = np.where(fechado & ~tem, np.hypot(*(np.ogrid[0:h, 0:w][k] - v for k, v in ((0, y * 2), (1, x * 2)))), 1e9); fechado &= lb != lb.flat[perto.argmin()]
    for p in BRANCO.get((cap, c), []): m = Image.new('1', (w, h)); ImageDraw.Draw(m).polygon([v * 2 for v in p], fill=1); fechado |= np.asarray(m) & ~I
    aberto = ~I & ~fechado & nd.binary_opening(tem, iterations=2)
    # a figura aberta para fora (saia que encosta no chão): cor forte é figura, tom lavado é fundo
    forte = aberto & (nd.uniform_filter(sat, 9) > 78); forte = nd.binary_opening(forte, iterations=3); fechado |= forte; aberto &= ~forte
    return I, fechado, aberto, cor, tom, med

def grava(f, rgb, esp, tipo, nx, ny, raio, camada):
    h, w = esp.shape; f.write(struct.pack('<iiffffi', w, h, 0, 0, .5, 0, camada))
    for a, t in ((np.clip(rgb, 0, 255).reshape(-1, 3), 'u1'), (esp, 'f4'), (tipo, 'u1'), (nx, 'f4'), (ny, 'f4'), (raio, 'f4')): f.write(np.ascontiguousarray(a, dtype=t).tobytes())

def rostos(I, cor):
    """onde há pele e olhos o desenho é miúdo: bolinhas menores perto de traço fino e denso"""
    d = nd.gaussian_filter(I.astype(float), 7); fino = nd.distance_transform_edt(I) < 2.4; return np.clip(1 - .55 * nd.gaussian_filter((I & fino).astype(float), 9) - .12 * d, .62, 1)

def cena(cap, c, folha):
    I, fechado, aberto, cor, tom, med = separa(cap, c, folha); h, w = I.shape; tudo = I | fechado | aberto; ys, xs = np.where(I | fechado); cx = [int(v) for v in (xs.min() // 2, ys.min() // 2, xs.max() // 2, ys.max() // 2)]
    # borda reta de moldura vira borda de papel rasgado
    yy, xx = np.mgrid[0:h, 0:w]; b = [cx[0] * 2, cx[1] * 2, cx[2] * 2, cx[3] * 2]; reta = [(I | fechado | aberto)[:, b[0]:b[0] + 10].any(1).mean(), (I | fechado)[b[1]:b[1] + 10].any(0).mean(), (I | fechado | aberto)[:, b[2] - 10:b[2]].any(1).mean(), (I | fechado)[b[3] - 10:b[3]].any(0).mean()]
    d = np.full((h, w), 1e3)
    for v, q in zip(((xx - b[0]), (yy - b[1]), (b[2] - xx), (b[3] - yy)), reta):
        if q > .34: d = np.minimum(d, v)
    rasgo = d + 26 - 62 * fbm(h, w, 90, 40 + c) > 0
    fino = rostos(I, cor); g = {}
    for nome, q in (('fina', ABRE.get((cap, c), 1.)), ('grande', 1.55)):
        with open(f'pts/{LETRA[cap]}{c}-{nome}.bin', 'wb') as f:
            fi = 1 - (1 - fino) * (1.15 if q > 1 else 1); var = (1 + .10 * (ruido(h, w, 28, 7) - .5))[..., None]
            m = aberto & rasgo; beira = np.clip(nd.distance_transform_edt(nd.binary_fill_holes(nd.binary_closing(tudo, iterations=6))) / 40, 0, 1); esp = np.where(m & (nd.distance_transform_edt(~I) > 1.4), (3.5 + 2.2 * (1 - beira)) * q, 0).astype('f4')
            esp[(beira < .55) & (fbm(h, w, 34, 9) > .30 + .75 * beira)] = 0; z = np.zeros((h, w), 'f4'); grava(f, cor * .97 * var, esp, np.full((h, w), CHAO, 'u1'), z, z, .46 * esp, 0)
            di = nd.distance_transform_edt(I) / 2; dc = nd.distance_transform_edt(fechado) / 2; esp = np.zeros((h, w), 'f4'); tipo = np.zeros((h, w), 'u1'); rgb = np.where(I[..., None], tom, cor)
            e = np.clip(1.30 + .46 * di, 1.3, 2.75) * fi * q; ok = I & rasgo & (di > .42 * min(q, 1.2) * np.sqrt(fi)); esp[ok] = e[ok]
            e = np.clip(1.85 + .22 * dc, 1.85, 3.) * fi * q; ok = fechado & rasgo & (dc > .55 * fi); esp[ok] = e[ok]; tipo[fechado] = CHEIO
            alt = nd.gaussian_filter(np.minimum(nd.distance_transform_edt(I | fechado) / 2, 16.), 5); gy, gx = np.gradient(alt); k = np.hypot(gx, gy) + 1e-6; k = np.minimum(k * 1.9, .95) / k
            grava(f, rgb * var, esp, tipo, -gx * k, -gy * k, np.where(tipo == TINTA, .475, .46) * esp, 1)
        nm = f'{LETRA[cap]}{c}-{nome}.bin'; g[nome] = int(subprocess.check_output(['./pontilha', 'pts/' + nm, 'site/pontos/' + nm], text=True).split()[-1])
    med.update(caixa=cx, bolinhas=g); return med

if __name__ == '__main__':
    cap = int(sys.argv[1]); folha = Image.open(sys.argv[2]).convert('RGB'); quais = [int(v) for v in sys.argv[3:]] or range(9); arq = f'alice-{cap}-medidas.json'; M = json.load(open(arq)) if os.path.exists(arq) else {}
    for c in quais: M[f'{LETRA[cap]}{c}'] = cena(cap, c, folha); print(LETRA[cap] + str(c), M[f'{LETRA[cap]}{c}'], flush=True)
    json.dump(M, open(arq, 'w'))
