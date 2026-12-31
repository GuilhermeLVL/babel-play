"""Os desenhos soltos dos capítulos 2 a 12: a cor vem das folhas pintadas (`pintadas/soltos-1..9.webp`, 6 × 6 desenhos cada) e as
bolinhas saem do mesmo empacotador do capítulo 1 (`colorir.py`). Muitos desenhos se repetem entre capítulos: cada um é feito uma vez.

    python3 soltos.py <pasta de saída> [capítulo ...]     escreve <saída>/alice-N/desenhos-{fina,grande}.bin
    python3 soltos.py --prova 70 81 95                    só mostra esses em tmp/amostra.png

`pintadas/soltos.json`: `ref` diz qual desenho é o índice i do capítulo N ("N:i" → k); de 66 em diante, k está nas folhas, na ordem.
Os de k < 66 são os do capítulo 1 e vêm do `desenhos-*.bin` que o `colorir.py` escreveu ao lado dele.
"""
import json, os, sys
import numpy as np
from multiprocessing import Pool
from PIL import Image
from scipy import ndimage as nd
import colorir as C

F = C.AQUI + '/pintadas/'; S = json.load(open(F + 'soltos.json')); NOVOS = S['novos']; Z, N = C.Z, C.N
DONO = {}
for r, k in S['ref'].items(): DONO.setdefault(k, tuple(int(v) for v in r.split(':')))
_folhas = {}
def celula(k):
    i = NOVOS.index(k); f = _folhas.setdefault(i // 36, Image.open(f'{F}soltos-{i // 36 + 1}.webp').convert('RGB')); L = f.width / 6; x, y = i % 6 * L, i % 36 // 6 * L
    return f.crop((round(x) + 2, round(y) + 2, round(x + L) - 2, round(y + L) - 2))
def caixa(m): y, x = np.where(m); return x.min(), y.min(), x.max() + 1, y.max() + 1
def original(k):
    """onde o desenho fica na célula de 196 do pacote: a pintura entra no mesmo lugar, para nada mudar de tamanho na tela"""
    cap, i = DONO[k]; f = Image.open(f'{C.RAIZ}/public/historias/alice-{cap}/desenhos.webp').convert('RGBA'); n = f.width // 196
    return np.asarray(f.crop((i % n * 196, i // n * 196, i % n * 196 + 196, i // n * 196 + 196)))[..., 3] > 90
def limpa(m, t): l, n = nd.label(m); a = np.bincount(l.ravel()); return m & ~((a < t)[l])
def pinta(k):
    c = np.asarray(celula(k)).astype(float); fig = limpa(nd.binary_opening(c.min(-1) < 214) | (c.max(-1) < 150), 30); b = caixa(fig); a = caixa(original(k))
    w, h = (a[2] - a[0]) * Z, (a[3] - a[1]) * Z; e = min(w / (b[2] - b[0]), h / (b[3] - b[1])); im = Image.fromarray(c.astype('u1')).crop(b); im = im.resize((max(1, round(im.width * e)), max(1, round(im.height * e))), Image.LANCZOS)
    G = Image.new('RGB', (N, N), (255, 255, 255)); G.paste(im, (round((a[0] + a[2]) / 2 * Z - im.width / 2), round((a[1] + a[3]) / 2 * Z - im.height / 2))); P = np.asarray(G).astype(float)
    lum = P.mean(-1); sat = P.max(-1) - P.min(-1)
    perto = nd.gaussian_filter(lum, 9); ink = limpa((lum < 74) | ((lum < 112) & (lum < perto - 34)), 24)
    papel = (P.min(-1) > 232) & (sat < 16); lb, _ = nd.label(papel & ~ink); borda = np.unique(np.r_[lb[0], lb[-1], lb[:, 0], lb[:, -1]]); fora = np.isin(lb, borda[borda > 0])
    # a beira clara entre o traço e o papel não é do desenho: à noite viraria um contorno branco
    fora = nd.binary_dilation(fora, iterations=7, mask=~ink & (P.min(-1) > 150)) | fora
    cl = np.where(ink, C.TINTA, np.where(fora, C.FORA, C.CLARO)); solto = limpa(cl != C.FORA, 90); cl[~solto] = C.FORA
    # a cor sem o traço, como nas cenas; o preto cheio (cartola, corvo) fica num tom que aparece também à noite
    val = (cl == C.CLARO) & ~nd.binary_dilation(ink, iterations=2); val = val if val.any() else cl == C.CLARO
    ix = nd.distance_transform_edt(~val, return_distances=False, return_indices=True); viz = P[ix[0], ix[1]]; viz = np.stack([nd.uniform_filter(viz[..., q], 5) for q in range(3)], -1)
    out = np.where(val[..., None], .4 * P + .6 * viz, viz); d = nd.distance_transform_edt(ink) / Z; miolo = nd.maximum_filter(d, 19) > 3.2
    it = np.stack([nd.gaussian_filter(np.where(ink, P[..., q], 0), 4) / (nd.gaussian_filter(ink.astype(float), 4) + 1e-3) for q in range(3)], -1); l2 = it.mean(-1, keepdims=True)
    cheio = it + np.maximum(0, 78 - l2) * np.array([.92, .94, 1.16]); traco = .5 * viz + .5 * np.array([120, 84, 60]); out = np.where(ink[..., None], np.where(miolo[..., None], cheio, traco), out)
    return cl, np.zeros((N, N), int), np.clip(out, 0, 255)
def faz(k):
    C.pinta = lambda _: pinta(k); C.D = {k % 256: {}}; return C.faz(k % 256)[1]
def antigos():
    ind = json.load(open(C.AQUI + '/indice.json')); r = {}
    for g, nome in enumerate(('fina', 'grande')):
        t = np.fromfile(f'{C.AQUI}/desenhos-{nome}.bin', C.DT, offset=4)
        for k, (a, n) in enumerate(ind[nome]): r.setdefault(k, []).append(t[a:a + n])
    return r
if __name__ == '__main__':
    C.compila()
    if sys.argv[1] == '--prova':
        ks = [int(v) for v in sys.argv[2:]]
        with Pool(3) as p: R = p.map(faz, ks, chunksize=1)
        a, b = C.folha([r[0] for r in R], '#efe9da', 216, 9, 2), C.folha([r[1] for r in R], '#101a38', 216, 9, 2); im = Image.new('RGB', (a.width, a.height * 2)); im.paste(a, (0, 0)); im.paste(b, (0, a.height)); im.save(C.TMP + '/amostra.png'); print([(k, len(r[0]), len(r[1])) for k, r in zip(ks, R)]); sys.exit()
    saida, caps = sys.argv[1], [int(v) for v in sys.argv[2:]] or range(2, 13); R = antigos()
    with Pool(3) as p: R.update(zip(NOVOS, p.map(faz, NOVOS, chunksize=4)))
    for cap in caps:
        os.makedirs(f'{saida}/alice-{cap}', exist_ok=True); ks = [k for _, k in sorted((int(r.split(':')[1]), k) for r, k in S['ref'].items() if r.startswith(f'{cap}:'))]
        for g, nome in enumerate(('fina', 'grande')):
            t = [R[k][g].copy() for k in ks]
            for i, v in enumerate(t): v['k'] = i
            t = np.concatenate(t); open(f'{saida}/alice-{cap}/desenhos-{nome}.bin', 'wb').write(np.uint32(len(t)).tobytes() + t.tobytes()); print(cap, nome, len(ks), len(t), flush=True)
