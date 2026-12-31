"""A Noite Estrelada, Vincent van Gogh, 1889 (domínio público). Uso: python3 noite.py <fotografia do quadro>"""
import sys

import cv2
import numpy as np
from comum import beira, gravar, rumo, suave

im = cv2.imread(sys.argv[1])
im = cv2.resize(im, None, fx=1.5, fy=1.5, interpolation=cv2.INTER_CUBIC)
lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(float)
L, a, b = lab[..., 0] / 255, lab[..., 1] - 128, lab[..., 2] - 128
h, w = L.shape
yy, xx = np.mgrid[0:h, 0:w]
u, v = xx / w, yy / h
# a pincelada: o que é mais claro que a vizinhança
pincel = L - cv2.GaussianBlur(L, (0, 0), 9)
fino = L - cv2.GaussianBlur(L, (0, 0), 3)
quente = (b > 10) & (L > 0.42)
cor = np.where(quente, 1, np.where((L > 0.62) & (b < 10), 0, 2))
# o cipreste e a serra são o escuro da cena: aparecem pelo fio da pincelada
e = np.clip(0.10 + 1.05 * suave(L, 0.24, 0.80) + 2.2 * np.clip(pincel, -0.2, 0.3), 0, 1) ** 1.35
e *= 0.35 + 0.65 * suave(fino, -0.05, 0.035)
c = np.clip(1.05 - 1.35 * L - 1.6 * pincel, 0, 1) ** 1.5
c = np.where(cor == 1, np.clip(0.25 + 1.5 * np.clip(b - 10, 0, 60) / 60, 0, 0.8), c)
c *= 0.35 + 0.65 * suave(-fino, -0.05, 0.035)
corC = np.where(cor == 1, 1, np.where(L < 0.33, 0, 2))
# quem fica parado: o cipreste (o escuro que nasce no canto de baixo) e a terra
serra = np.interp(u, [0, 0.15, 0.36, 0.45, 0.60, 0.75, 0.88, 1.0], [0.70, 0.74, 0.70, 0.66, 0.62, 0.60, 0.53, 0.50])
escuro = cv2.morphologyEx((cv2.GaussianBlur(L, (0, 0), 5) < 0.31).astype('uint8'), cv2.MORPH_OPEN, np.ones((9, 9)))
escuro[(u > 0.42) | (u < 0.08)] = 0
_, pedaco = cv2.connectedComponents(escuro)
cipreste = cv2.dilate((pedaco == pedaco[int(h * 0.72), int(w * 0.20)]).astype('uint8'), np.ones((13, 13))) > 0
anda = (v < serra) & ~cipreste
# para onde: a pincelada diz a linha, e os redemoinhos do quadro dizem o sentido
dx, dy = rumo(L)
gx, gy = np.full_like(u, 1.0), 0.25 * np.sin(u * 7)
for cx, cy, r, volta in [(0.47, 0.33, 0.13, 1), (0.69, 0.47, 0.09, 1), (0.91, 0.17, 0.12, -1), (0.36, 0.53, 0.07, -1), (0.71, 0.23, 0.06, 1), (0.60, 0.09, 0.05, -1), (0.23, 0.17, 0.05, 1), (0.11, 0.05, 0.05, -1), (0.35, 0.05, 0.05, 1), (0.13, 0.48, 0.04, 1), (0.33, 0.33, 0.03, -1)]:
    px, py = (u - cx) * w / h, v - cy
    k = 6 * np.exp(-(px**2 + py**2) / r**2) / r
    gx, gy = gx - volta * py * k, gy + volta * px * k
s = np.where(dx * gx + dy * gy < 0, -1.0, 1.0)
ang = (np.arctan2(-dy * s, dx * s) / (2 * np.pi)) % 1.0
mapa = np.where(anda, (1 + np.round(ang * 62)) / 63, 0.0)
fim = beira(h, w, 0.12, 0.10, 0.09, 0.24)
corte = slice(int(h * 0.02), int(h * 0.86))
for luz, d, k in [('escuro', e, cor), ('claro', c, corC)]:
    gravar('noite', luz, (d * fim)[corte], k[corte], mapa[corte], 800, vizinho=True)
