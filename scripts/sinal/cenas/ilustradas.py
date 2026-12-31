"""As 18 cenas ilustradas (feitas com IA no Higgsfield, conta do dono, 31/12/2026): do recorte da folha aos mapas.
Uso: python3 scripts/sinal/cenas/ilustradas.py [temas...]"""
import os
import sys

import cv2
import numpy as np
from comum import beira, gravar, suave


def ler(arq):
    im = cv2.imread(arq).astype(float)
    b, g, r = im[..., 0], im[..., 1], im[..., 2]
    v = np.clip(im.max(2) / 255, 0, 1)
    v = np.clip((v - 0.10) / 0.90, 0, 1)
    laranja = (r - b > 55) & (r > g * 1.18)
    azul = (b - r > 38) & ~laranja
    # um ponto isolado não tem cor própria: vale a da vizinhança
    m = lambda a: cv2.GaussianBlur((a * v).astype('float32'), (0, 0), 2.2)
    pesos = np.stack([m(~laranja & ~azul), m(laranja) * 1.1, m(azul) * 1.1])
    return v, np.argmax(pesos, 0)


def silhueta(v, junta):
    """O corpo do que está desenhado: fecha os vãos entre os traços e enche os buracos pequenos."""
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (junta, junta))
    m = cv2.morphologyEx((v > 0.16).astype('uint8'), cv2.MORPH_CLOSE, k)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), 'uint8'))
    return cv2.GaussianBlur(m.astype('float32'), (0, 0), 1.0)


def escuro(v, cor, cheio=0.5):
    """O grão é luz. Uma área toda branca vira placa: ela perde grãos no meio e guarda a beira e a sombra."""
    liso = cv2.GaussianBlur(v.astype('float32'), (0, 0), 9)
    return v**1.15 * (1 - (1 - cheio) * suave(liso, 0.55, 0.95))


def relevo(v, piso=0.24, raio=11):
    """Uma folha ou um bolinho todo branco não tem volume: uma luz de cima, à esquerda, acende a beira de cá e apaga a de lá."""
    alto = cv2.GaussianBlur(v.astype('float32'), (0, 0), raio)
    gx, gy = cv2.Sobel(alto, cv2.CV_32F, 1, 0), cv2.Sobel(alto, cv2.CV_32F, 0, 1)
    luz = (0.55 * gx + 0.85 * gy) * raio * 0.32
    fino = v - cv2.GaussianBlur(v.astype('float32'), (0, 0), 2.5)
    return np.clip(v**1.2 * (piso + 0.95 * suave(luz, -0.02, 0.34)) + 0.35 * np.clip(fino, 0, 1), 0, 1)


def claro(v, cor, junta=17, corpo=0.85, traco=0.0, ganho=1.12, sm=1.2):
    """O grão é tinta: onde era luz fica o papel, e a sombra e o contorno recebem os grãos. A cor continua cor."""
    m = silhueta(v, junta)
    liso = cv2.GaussianBlur(v.astype('float32'), (0, 0), sm)
    tinta = m * np.clip(1 - ganho * liso, 0, 1) ** 1.1 * corpo
    contorno = np.clip(cv2.GaussianBlur(m, (0, 0), 3.0) * (1 - m) * 3, 0, 1) + np.clip(m * (1 - cv2.GaussianBlur(m, (0, 0), 3.0)) * 3, 0, 1)
    cores = (cor > 0) * (0.22 + 0.55 * v) * m
    return np.clip(np.maximum(np.maximum(tinta, contorno * 0.8 * (v > 0.05) * (corpo > 0)), np.maximum(cores * (corpo > 0), traco * v)), 0, 1)


def faixa(h, w):
    yy, xx = np.mgrid[0:h, 0:w]
    return xx / w, yy / h


CENAS = {}


def cena(f):
    CENAS[f.__name__] = f
    return f


def padrao(v, cor, **k):
    ke = {x: k.pop(x) for x in ('cheio',) if x in k}
    return escuro(v, cor, **ke), claro(v, cor, **k)


if __name__ == '__main__':
    import mapas  # noqa: F401  (registra as cenas no módulo importado, não neste __main__)
    from ilustradas import CENAS

    pasta = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fontes')
    for nome in sys.argv[1:] or CENAS:
        v, cor = ler(os.path.join(pasta, f'{nome}.webp'))
        CENAS[nome](nome, v, cor)
