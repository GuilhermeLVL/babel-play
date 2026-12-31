"""A Grande Onda de Kanagawa, Katsushika Hokusai, c. 1831 (domínio público). Uso: python3 onda.py <fotografia da gravura>"""
import sys

import cv2
import numpy as np
from comum import beira, gravar, suave

im = cv2.imread(sys.argv[1])[8:506, 6:922]
im = cv2.resize(im, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(float)
L, a, b = lab[..., 0] / 255, lab[..., 1] - 128, lab[..., 2] - 128
h, w = L.shape
yy, xx = np.mgrid[0:h, 0:w]
marinho = (b < 2) & (L < 0.60)
agua = ~marinho & (a < -5) & (L > 0.42) & (b < 14)
madeira = (b > 20) & (a > 1) & (L < 0.84)
# o céu enche a partir de alguns pontos e para no contorno da onda
livre = cv2.erode((~(L > 0.865) & ~marinho & ~agua).astype('uint8'), np.ones((3, 3)))
_, pedaco = cv2.connectedComponents(livre)
ceu = np.isin(pedaco, [pedaco[y, x] for x, y in [(1400, 300), (300, 60), (900, 480), (1500, 600), (1000, 60)] if pedaco[y, x]])
ceu = cv2.dilate(ceu.astype('uint8'), np.ones((5, 5))).astype(bool)
letreiro = (xx > 30) & (xx < 210) & (yy > 20) & (yy < 330)
ceu |= letreiro
cor = np.zeros((h, w), int)
cor[marinho | agua] = 2
cor[madeira & ~ceu] = 1
traco = np.clip((cv2.GaussianBlur(L, (0, 0), 6) - L) * 6, 0, 1)
claridade = cv2.morphologyEx((L * 255).astype('uint8'), cv2.MORPH_TOPHAT, np.ones((15, 15))) / 255
fuji = (xx > 1080) & (xx < 1330) & (yy > 610) & (yy < 775)
gota = ceu & ~letreiro & ~fuji & (claridade > 0.07) & (xx > 700)

# no escuro a espuma é a luz, e o azul fundo quase some
e = np.where(cor == 0, 0.10 + 0.90 * np.clip((L - 0.70) / 0.26, 0, 1) ** 1.6, 0)
e = np.where(agua, 0.42, e)
e = np.where(marinho, 0.05 + 0.50 * np.clip((L - 0.18) / 0.35, 0, 1), e)
e = np.where(cor == 1, 0.85 * np.clip(L * 1.15, 0, 1), e)
e = e * (1 - 0.95 * traco)
e = np.where(ceu, 0, e)
e = np.where(gota, 0.9 * np.clip(claridade * 5, 0, 1), e)
# no papel a tinta é o marinho e o traço, como na gravura
c = np.where(marinho, 1 - 0.5 * np.clip((L - 0.2) / 0.4, 0, 1), 0)
c = np.where(agua, 0.30, c)
c = np.where(cor == 1, 0.55, c)
c = np.maximum(c, np.where((cor == 0) & ~ceu, np.clip(traco * 1.3, 0.012, 1), 0))
c = np.where(ceu, 0, c)
corC = np.where(marinho, 0, cor)

# o que se mexe: 1 = gota no ar, 0,3 a 0,8 = água (mais solta no alto da onda), 0 = monte e barcos
grande = suave(xx, 1250, 700) * suave(yy, 760, 260)
mapa = np.where(cor == 1, 0.0, 0.3 + 0.5 * grande)
mapa = np.where(fuji, 0.0, mapa)
mapa = np.where(cv2.dilate(gota.astype('uint8'), np.ones((7, 7))) & ceu, 1.0, mapa)
fim = beira(h, w, 0.08, 0.10, 0.0, 0.14)
corte = slice(36, 960)
gravar('onda', 'escuro', (e * fim)[corte], cor[corte], mapa[corte])
gravar('onda', 'claro', (c * fim)[corte], corC[corte], mapa[corte])
