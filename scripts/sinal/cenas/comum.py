"""O que é comum às cenas pintadas dos temas: separar a tinta, conferir e gravar no formato que `forma/cenas.ts` lê."""
import os

import cv2
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(AQUI, '../../../public/sinal/cenas')


def suave(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def beira(h, w, esq=0.1, dir=0.1, cima=0.0, baixo=0.12):
    """A cena se apaga perto da beira, em vez de acabar num corte."""
    u = (np.arange(w) + 0.5) / w
    v = (np.arange(h) + 0.5) / h
    um = lambda x, f: suave(x, 0, f) if f else np.ones_like(x)
    return (um(u, esq) * um(1 - u, dir))[None, :] * (um(v, cima) * um(1 - v, baixo))[:, None]


def gravar(tema, luz, dens, cor, mapa, largura=960, vizinho=False):
    """`dens` 0..1 (quantos grãos), `cor` 0/1/2 e `mapa` 0..1 (o que se mexe, e quanto). `luz`: 'escuro' ou 'claro'.
    `vizinho`: o mapa é uma direção, e a média de duas direções não quer dizer nada."""
    h0, w0 = dens.shape
    w = largura & ~3
    h = int(round(h0 * w / w0)) & ~3
    menor = lambda a, inter=cv2.INTER_AREA: cv2.resize(a.astype('float32'), (w, h), interpolation=inter)
    d = np.clip(menor(dens), 0, 1)
    # a cor de cada quarteirão é a de quem tem mais tinta nele
    pesos = [cv2.resize((dens * (cor == k)).astype('float32'), (w // 2, h // 2), interpolation=cv2.INTER_AREA) for k in range(3)]
    c = np.argmax(np.stack(pesos), 0) * 127.5
    m = cv2.resize(mapa.astype('float32'), (w // 2, h // 2), interpolation=cv2.INTER_NEAREST if vizinho else cv2.INTER_AREA) * 255
    folha = np.vstack([d * 255, np.hstack([c, m])]).round().astype('uint8')
    os.makedirs(SAIDA, exist_ok=True)
    arq = os.path.join(SAIDA, f'{tema}-{luz}.webp')
    cv2.imwrite(arq, cv2.merge([folha] * 3), [cv2.IMWRITE_WEBP_QUALITY, 72])
    print(tema, luz, (w, h), os.path.getsize(arq) // 1024, 'KB')


def rumo(L, sigma=3.0, junta=5.0):
    """Para que lado corre a pincelada em cada lugar: um vetor unitário (sem dizer qual das duas pontas é a frente)."""
    liso = cv2.GaussianBlur(L, (0, 0), sigma / 2)
    gx, gy = cv2.Sobel(liso, cv2.CV_64F, 1, 0), cv2.Sobel(liso, cv2.CV_64F, 0, 1)
    m = lambda a: cv2.GaussianBlur(a, (0, 0), junta)
    ang = 0.5 * np.arctan2(2 * m(gx * gy), m(gx * gx) - m(gy * gy)) + np.pi / 2
    return np.cos(ang), np.sin(ang)
