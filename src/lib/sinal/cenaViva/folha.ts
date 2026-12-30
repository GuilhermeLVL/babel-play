import { campoDeSilencio, CELULA, liso, mist } from './contas';
import { POR_GRAO } from './gravura';
import { NUMEROS, TETO } from './pincel';
import type { Cor, Folha } from './tipos';

/** A folha que as cenas recebem, com o que só o motor mexe. */
export interface FolhaDoMotor extends Folha {
  w: number;
  h: number;
  u: number;
  t: number;
  som: number;
  lugar: { x: number; y: number; w: number; h: number };
  chao: number;
  topo: number;
  olhar: number;
  ocupado: number;
  indo: 1 | -1;
  troca: number;
  claro: boolean;
  /** Multiplica a força de tudo o que vier depois. */
  forca: number;
  /** O que o texto da tela cala; `null` = nada (cartão do tema). */
  silencio: Float32Array | null;
  /** O que o objeto do meio cala, e quanto. */
  vulto: Float32Array | null;
  vultoForca: number;
  /** 1 = só o que está dentro do lugar aparece, e some para os lados. */
  recorte: number;
  /** O tamanho das bolinhas (a pessoa escolhe em "Monte o seu"). */
  grao: number;
  /** O ponteiro, em pixels; longe = fora da cena. */
  mao: { x: number; y: number; forca: number };
  ecos: Float32Array;
  lista: Float32Array;
  quantas: number;
  comeca(): void;
}
/** Quantos quadros de som a folha lembra (a 30 por segundo). */
export const ECOS = 90;
const LONGE = 90;

export function criarFolha(): FolhaDoMotor {
  const lista = new Float32Array(TETO * NUMEROS);
  let teto = new Float32Array(0);
  /** Pixels por casa do horizonte. */
  const CASA = 4;
  const por = (x: number, y: number, r: number, cor: Cor, a: number, macia: number) => {
    const i = f.quantas * NUMEROS;
    lista[i] = x;
    lista[i + 1] = y;
    lista[i + 2] = r;
    lista[i + 3] = cor;
    lista[i + 4] = a;
    lista[i + 5] = macia;
    f.quantas++;
  };
  /** Quanto se vê neste ponto: o texto cala, o objeto cala, e embaixo do chão (onde mora o texto) tudo recua. */
  const seVe = (x: number, y: number) => {
    let a = f.forca;
    if (f.silencio || f.vulto) {
      const i = Math.round(y / CELULA) * (Math.ceil(f.w / CELULA) + 1) + Math.round(x / CELULA);
      if (f.silencio) a *= f.silencio[i] ?? 1;
      if (f.vulto) a *= mist(1, f.vulto[i] ?? 1, f.vultoForca);
    }
    if (f.recorte > 0.01) a *= mist(1, liso(((f.lugar.w * 0.5 - Math.abs(x - f.lugar.x)) / f.lugar.w) * 4), f.recorte);
    if (f.silencio) {
      if (y < f.topo) a *= liso((y - f.topo + 26) / 26);
      /* o lugar termina antes do texto, por igual na largura toda: recorte em volta de uma frase parece buraco */
      if (y > f.chao) a *= 1 - liso((y - f.chao) / (62 * f.u));
    }
    return a;
  };
  const f: FolhaDoMotor = {
    w: 0,
    h: 0,
    u: 1,
    t: 0,
    som: 0,
    lugar: { x: 0, y: 0, w: 0, h: 0 },
    chao: 0,
    topo: 0,
    olhar: 0,
    ocupado: 0,
    indo: 1,
    troca: 0,
    claro: false,
    forca: 1,
    silencio: null,
    vulto: null,
    vultoForca: 0,
    recorte: 0,
    grao: 1,
    mao: { forca: 0, x: -999, y: -999 },
    ecos: new Float32Array(ECOS),
    lista,
    quantas: 0,
    comeca() {
      f.quantas = 0;
      f.forca = 1;
      const n = Math.ceil(f.w / CASA) + 1;
      if (teto.length !== n) teto = new Float32Array(n);
      teto.fill(1e6);
    },
    eco: (s) => f.ecos[Math.min(ECOS - 1, Math.max(0, Math.round(s * 30)))],
    p(x, y, r, cor = 0, forca = 1) {
      if (f.quantas >= TETO || !(x > -4 && y > -4 && x < f.w + 4 && y < f.h + 4)) return;
      const a = forca * seVe(x, y);
      if (a < 0.02) return;
      if (f.mao.forca > 0.02) {
        const dx = x - f.mao.x;
        const dy = y - f.mao.y;
        const d = Math.hypot(dx, dy);
        if (d < LONGE) {
          const k = (Math.exp(-((d / 38) ** 2)) * 9 * f.mao.forca) / (d + 0.01);
          x += dx * k;
          y += dy * k;
        }
      }
      por(x, y, r * f.grao, cor, a > 1 ? 1 : a, 0);
    },
    luz(x, y, r, cor = 1, forca = 0.3) {
      if (f.quantas >= TETO) return;
      const a = forca * seVe(x, y);
      if (a > 0.01) por(x, y, r, cor, a, 1);
    },
    cobre(x, y, meia = CASA) {
      const ate = Math.min(teto.length - 1, Math.round((x + meia) / CASA));
      for (let i = Math.max(0, Math.round((x - meia) / CASA)); i <= ate; i++) if (y < teto[i]) teto[i] = y;
    },
    escondido(x, y) {
      /* fora da folha não se consulta: índice negativo num vetor desses custa caro */
      const i = Math.round(x / CASA);
      return i >= 0 && i < teto.length && y > teto[i];
    },
  };
  return f;
}

/** O vulto de um objeto formado: a mesma conta do silêncio, com as bolinhas dele no lugar do texto. */
export function vultoDe(
  w: number,
  h: number,
  pontos: Float32Array,
  cx: number,
  cy: number,
  alto: number,
): Float32Array {
  const caixas = [];
  for (let i = 0; i < pontos.length; i += POR_GRAO * 3)
    caixas.push({ x: cx + pontos[i] * alto, y: cy + pontos[i + 1] * alto, w: 0, h: 0 });
  return campoDeSilencio(w, h, caixas, 1.2);
}
