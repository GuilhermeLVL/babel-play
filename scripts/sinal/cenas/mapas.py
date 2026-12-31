"""O que se mexe em cada cena ilustrada. `u` e `v` vão de 0 a 1, do canto de cima à esquerda. O número do mapa é o combinado com `formas/<tema>.glsl`."""
import cv2
import numpy as np
from comum import beira, gravar, suave
from ilustradas import cena, claro, escuro, faixa, relevo, silhueta

LINHA = dict(corpo=0.0, traco=0.95)
TROCA = np.array([0, 2, 1])  # o destaque e a segunda cor trocam de lugar: a água é da cor do tema, a flor é da outra


def salvar(nome, v, cor, mapa, fim=(0.0, 0.0, 0.0, 0.0), cheio=0.5, largura=1000, antes=None, volume=None, tinta=None, **k):
    h, w = v.shape
    b = beira(h, w, *fim)
    e = relevo(v, volume) if volume else escuro(v, cor, cheio)
    c = claro(v, cor, **k)
    if antes:
        e, c = antes(e, c)
    if w / h < 1.1:
        largura = int(660 * w / h)
    for luz, d in (('escuro', e), ('claro', c)):
        gravar(nome, luz, d * b, cor if tinta is None or luz == 'escuro' else tinta, mapa, largura)


def oval(u, v, cx, cy, rx, ry):
    return ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2


def solto(v, area):
    """Os pedaços pequenos que não encostam em nada: gota, faísca, estrela."""
    n, r, st, _ = cv2.connectedComponentsWithStats(cv2.dilate((v > 0.2).astype('uint8'), np.ones((3, 3))))
    return (st[:, cv2.CC_STAT_AREA] < area)[r] & (r > 0)


@cena
def agua(n, v, cor):
    u, y = faixa(*v.shape)
    mapa = np.where(y > 0.50, 0.3, 0.6)  # 0,3 a água deitada; 0,6 a coroa; 1 as gotas
    mapa[(np.abs(u - 0.5) < 0.18) & (y < 0.66)] = 0.6
    mapa[solto(v, 1500) & (y < 0.45)] = 1.0
    salvar(n, v, TROCA[cor], mapa, (0.05, 0.05, 0, 0.03), **LINHA)


@cena
def babel(n, v, cor):
    u, y = faixa(*v.shape)
    torre = np.abs(u - 0.50) < 0.13 + 0.30 * np.clip(y - 0.05, 0, 1)
    nuvem = (y < 0.32) & ((u < 0.40) | (u > 0.56)) & (~torre | (y > 0.02) & (np.abs(y - 0.15) < 0.09) & ((u < 0.35) | (u > 0.62)))
    mapa = np.where(nuvem, 1.0, 0.0)
    mapa[(y > 0.62) & ~torre & (u < 0.2)] = 0.5  # o mar e os barcos
    salvar(n, v, cor, mapa, (0.04, 0.04, 0, 0.06), cheio=0.8, junta=9, ganho=1.75, sm=2.0, corpo=0.9)


@cena
def brasa(n, v, cor):
    u, y = faixa(*v.shape)
    fogo = (cor != 2) & (y < 0.66)
    mapa = np.where(fogo, 0.25 + 0.6 * suave(0.70 - y, 0, 0.6), 0.0)
    mapa[(cor != 2) & (y >= 0.60) & (y < 0.84)] = 0.12  # a brasa entre as toras
    mapa[solto(v, 220) & (y < 0.6)] = 1.0
    salvar(n, v, cor, mapa, (0.16, 0.14, 0, 0.05), cheio=0.8, **LINHA)


@cena
def chuva(n, v, cor):
    h, w = v.shape
    u, y = faixa(h, w)
    laranja = cv2.dilate((cor == 1).astype('uint8'), np.ones((9, 9))) > 0
    cabo = (np.abs(u - 0.42 - 0.40 * (0.62 - y)) < 0.06) & (y > 0.40) & (y < 0.70)
    guarda = (laranja & (y < 0.655) & (u > 0.2)) | cabo
    ceu, chao = v * (y < 0.53), v * (y >= 0.53)
    alto = ceu * (y < 0.27)
    # onde estava o guarda-chuva, a chuva de cima e as pedras de baixo se repetem
    limpo = np.where((y > 0.27) & (u > 0.2), np.roll(alto, int(h * 0.262), 0), ceu)
    pedra = np.where((y < 0.70) & (u > 0.2), np.roll(chao, -int(h * 0.17), 0), chao) * (y >= 0.53)
    # a rua continua para os dois lados: a mesma, emendada numa faixa em que uma some enquanto a outra aparece
    L, meio, passo = int(w * 3), w, int(w * 0.72)
    v3, m3, c3 = np.zeros((h, L)), np.zeros((h, L)), np.zeros((h, L), int)
    porta = suave(np.arange(w) / w, 0.02, 0.28) * suave(1 - np.arange(w) / w, 0.02, 0.28)
    borda = suave(y, 0.50, 0.60)
    for k in (-1, 1):
        for q, area, peso in ((limpo, y < 0.53, 1.0), (pedra * borda, y >= 0.53, porta[None, :])):
            for n1 in (1, 2):
                a = meio + k * passo * n1
                x0, x1 = max(0, a), min(L, a + w)
                if x1 <= x0:
                    continue
                f = (q * peso * area)[:, x0 - a:x1 - a]
                c3[:, x0:x1] = np.where(f > v3[:, x0:x1], np.where(cor == 1, 2, cor)[:, x0 - a:x1 - a], c3[:, x0:x1])
                v3[:, x0:x1] = np.maximum(v3[:, x0:x1], f)
    centro = np.where(guarda, v, v * np.where(y < 0.53, 1.0, porta[None, :] * borda))
    f = np.maximum(v3[:, w:2 * w], centro)
    f = np.where(guarda | (cv2.dilate(guarda.astype('uint8'), np.ones((13, 13))) > 0), centro, f)
    c3[:, w:2 * w] = np.where(centro >= v3[:, w:2 * w], cor, c3[:, w:2 * w])
    v3[:, w:2 * w] = f
    m3[:] = np.where(np.tile(y[:, :1], (1, L)) < 0.53, 1.0, 0.35)
    m3[:, w:2 * w] = np.where(guarda, 0.7, m3[:, w:2 * w])
    x0, x1 = int(w * 0.30), int(w * 2.70)
    salvar(n, v3[:, x0:x1], c3[:, x0:x1], m3[:, x0:x1], (0.30, 0.30, 0.12, 0.10), cheio=0.9, **LINHA)


@cena
def cinema(n, v, cor):
    u, y = faixa(*v.shape)
    mapa = np.zeros_like(v)
    for k, (cx, cy, rx, ry) in enumerate([(0.235, 0.172, 0.090, 0.158), (0.090, 0.315, 0.078, 0.130), (0.140, 0.600, 0.075, 0.125)]):
        mapa[oval(u, y, cx, cy, rx, ry) < 1] = 0.3 + 0.2 * k
    mapa[(u > 0.445) & (np.abs(y - 0.42 - 0.04 * u) < 0.03 + 0.62 * (u - 0.42))] = 1.0
    feixe = (u > 0.43) & (np.abs(y - 0.42 - 0.04 * u) < 0.08 + 0.62 * (u - 0.42)) & (cor == 0)
    salvar(n, v, cor, mapa, (0, 0.10, 0, 0), cheio=0.9, tinta=np.where(feixe, 1, cor), antes=lambda e, c: (e, np.where(feixe, c * 0.62, c)), **LINHA)


@cena
def fliperama(n, v, cor):
    u, y = faixa(*v.shape)
    tela = (u > 0.30 - 0.07 * (y - 0.3)) & (u < 0.72 - 0.10 * (y - 0.3)) & (y > 0.30 + 0.02 * u) & (y < 0.55 + 0.04 * u)
    mapa = np.where(tela, 0.5, 0.0)
    mapa[tela & (oval(u, y, 0.492, 0.418, 0.09, 0.055) < 1)] = 1.0  # a nave
    mapa[(cor == 1) & (y < 0.18)] = 0.25  # o letreiro
    salvar(n, v, cor, mapa, (0, 0, 0, 0.12), cheio=0.9, **LINHA)


@cena
def jardim(n, v, cor):
    u, y = faixa(*v.shape)
    flor = oval(u, y, 0.50, 0.50, 0.185, 0.42) < 1
    mapa = np.where(flor, 0.15, 0.30 + 0.35 * suave(np.abs(u - 0.5), 0.12, 0.5) * suave(1 - y, 0, 0.8))
    ave = (u > 0.735) & (y < 0.57) & (u + 0.25 * y > 0.80) & ~((u < 0.83) & (y > 0.335) & (u + 0.55 * y < 1.03))
    mapa[ave] = 0.85
    mapa[ave & (u > 0.835) & (y < 0.40)] = 1.0
    salvar(n, v, TROCA[cor], mapa, (0.02, 0.02, 0, 0.08), volume=0.30, junta=5, ganho=1.05)


@cena
def mochi(n, v, cor):
    u, y = faixa(*v.shape)
    mapa = np.where((cor == 1) | ((y < 0.72 - 0.75 * u) & (u < 0.8)), 0.4, 0.0)
    mapa[(u > 0.79) & (y < 0.42) & (np.abs(u - 0.90) < 0.09)] = 1.0
    mapa[(u > 0.78) & (y > 0.375)] = 0.0
    salvar(n, v, TROCA[cor], mapa, volume=0.26, junta=5, ganho=1.05)


@cena
def neon(n, v, cor):
    u, y = faixa(*v.shape)
    mapa = np.where(cor > 0, 1.0, 0.0)
    mapa[(y > 0.70) & (np.abs(u - 0.5) < 0.5 * (y - 0.62))] = 0.5  # o chão molhado
    salvar(n, v, cor, mapa, (0.12, 0.12, 0.04, 0.10), cheio=1.0, **LINHA)


@cena
def notion(n, v, cor):
    u, y = faixa(*v.shape)
    mapa = 0.15 + 0.5 * suave(0.80 - y, 0, 0.8)
    mapa[(u < 0.25) & (y < 0.36) | (u > 0.75) & (y < 0.235)] = 1.0
    mapa[(cor == 1) & (y > 0.66) & (u < 0.36)] = 0.8
    salvar(n, v, cor, mapa, volume=0.38, junta=5, ganho=1.05)


@cena
def origami(n, v, cor):
    u, y = faixa(*v.shape)
    mapa = np.full_like(v, 0.3)
    mapa[(u > 0.34) & (u < 0.52) & (y < 0.25) & (u + 0.9 * y > 0.38)] = 0.8
    mapa[(u > 0.78) & (y < 0.39)] = 1.0
    salvar(n, v, cor, mapa, volume=0.24, junta=5, ganho=1.05)


@cena
def papel(n, v, cor):
    u, y = faixa(*v.shape)
    # o desenho gravado no tinteiro sai: vidro liso
    for x0, x1 in ((0.735, 0.822), (0.836, 0.915)):
        dentro = (u > x0) & (u < x1) & (y > 0.61) & (y < 0.755)
        v = np.where(dentro, 0.16 + 0.55 * suave(np.abs((u - x0) / (x1 - x0) - 0.25), 0.10, 0.02), v)
        cor = np.where(dentro, 2, cor)
    tinta = cor == 1
    ys = [0, 0.02, 0.20, 0.40, 0.50, 0.65, 0.79]
    esq, dir_ = (np.interp(y[:, :1], ys, k) for k in ([0.79, 0.79, 0.695, 0.645, 0.640, 0.612, 0.592], [0.975, 0.975, 0.89, 0.775, 0.705, 0.660, 0.620]))
    pena = (u > esq) & (u < dir_) & (y < 0.79)
    mapa = np.where(tinta, 0.5, 0.0)
    mapa[pena & ~tinta] = 1.0

    def folha(e, c):
        # a folha em branco é papel: no escuro ela é só um véu, para a escrita aparecer
        lisa = (cv2.GaussianBlur((v > 0.93).astype('float32'), (0, 0), 5) > 0.8) & (y > 0.30) & (~pena | (y > 0.45))
        return np.where(lisa, 0.10, np.where(tinta, np.maximum(e, 0.95), e)), np.where(tinta, 0.95, c)

    salvar(n, v, cor, mapa, volume=0.34, junta=5, ganho=1.05, antes=folha)


@cena
def radio(n, v, cor):
    u, y = faixa(*v.shape)
    mapa = np.where((u < 0.222) | (u > 0.782), 1.0, 0.0)
    mapa[oval(u, y, 0.623, 0.52, 0.088, 0.225) < 1] = 0.5

    def ondas(e, c):
        o = mapa == 1.0
        return np.where(o, np.clip(e * 1.8, 0, 1), e), np.where(o, 0.95 * v, c)

    salvar(n, v, cor, mapa, cheio=0.9, junta=9, ganho=1.9, sm=2.0, antes=ondas)


@cena
def vercel(n, v, cor):
    u, y = faixa(*v.shape)
    r = np.sqrt(oval(u, y, 0.497, 0.56, 0.5, 0.5 * 2.04 / 1.0))
    cheia = suave(cv2.GaussianBlur(v.astype('float32'), (0, 0), 7), 0.10, 0.20)  # o vão da escada fica vazio, sem mancha
    salvar(n, v, cor, np.clip(r, 0, 1), (0.10, 0.10, 0.07, 0.07), cheio=0.8, antes=lambda e, c: (e, c * cheia), junta=41, ganho=1.45, sm=1.6)


@cena
def vinil(n, v, cor):
    u, y = faixa(*v.shape)
    d = oval(u, y, 0.425, 0.465, 0.416, 0.405)
    mapa = np.where(d < 1.0, 0.5, 0.0)
    mapa[oval(u, y, 0.425, 0.435, 0.128, 0.135) < 1] = 0.25
    braco = (u > 0.53) & (y < 0.68) & (y > 0.62 - 1.05 * (u - 0.535)) & (y < 0.70 - 0.75 * (u - 0.55)) & (cor != 2) & (u > 0.55 + 0.15 * (0.55 - y))
    mapa[braco | (u > 0.845)] = 0.0
    salvar(n, v, cor, mapa, cheio=0.9, junta=13, ganho=1.25, sm=1.0)


@cena
def vagalume(n, v, cor):
    u, y = faixa(*v.shape)
    mapa = np.where(cor == 1, 1.0, np.where(y > 0.66, 0.25 + 0.4 * suave(y, 0.66, 0.8) * suave(1.02 - y, 0, 0.3), 0.0))
    salvar(n, v, cor, mapa, (0.12, 0.12, 0.10, 0.12), cheio=1.0, **LINHA)


@cena
def areia(n, v, cor):
    u, y = faixa(*v.shape)
    mapa = np.where((cor == 1) & (y < 0.42), 0.0, 0.4)
    crista = cv2.GaussianBlur((v > 0.8).astype('float32'), (0, 0), 3) * (cor != 1)
    mapa = np.where(crista > 0.45, 0.8, mapa)
    salvar(n, v, cor, mapa, (0.12, 0.12, 0, 0.12), cheio=0.62, **LINHA)


@cena
def ninfeia(n, v, cor):
    u, y = faixa(*v.shape)
    mapa = np.where((cor == 2) & (y > 0.36), 0.4, 0.0)
    folha = (y > 0.52) & (cor != 2)
    mapa[folha] = 0.6
    ramo = ((u < 0.33) | (u > 0.70)) & (cor == 0) & (y < 0.60)
    mapa[ramo] = 1.0
    mapa[(np.abs(u - 0.5) < 0.30) & (y < 0.52) & (cor == 0)] = 0.0
    salvar(n, v, TROCA[cor], mapa, (0.10, 0.10, 0.03, 0.10), cheio=0.7, **LINHA)
