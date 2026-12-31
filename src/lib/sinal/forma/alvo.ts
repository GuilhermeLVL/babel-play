import type { CenaDoSinal } from '../cenas';
import type { NomeDoDesenho } from '../desenhos';
import { DIZ, doTema, type Momento } from './temas';

/** O que o palco tem de mostrar para uma cena: a forma do tema, ou uma nuvem de pontos. `lado`: metade da tela (a conversa). */
export type Alvo =
  | { tipo: 'forma'; tema: string; lado: number }
  | { tipo: 'gravura'; nome: NomeDoDesenho; lado: number }
  | { tipo: 'escrita'; linhas: string[]; destaque: (boolean | null)[]; borrao: number; lado: 0 }
  | { tipo: 'grafico'; cena: Extract<CenaDoSinal, { tipo: 'colunas' | 'memoria' | 'mapa' | 'medida' }>; lado: 0 };

export function momentoDe(cena: CenaDoSinal | null | undefined): Momento | null {
  if (!cena) return null;
  if (cena.tipo === 'onda' || cena.tipo === 'som') return 'som';
  if (cena.tipo === 'objeto') return cena.momento ?? DIZ[cena.nome] ?? null;
  return null;
}

/** Uma cena das telas, traduzida para o tema em vigor. Pura. */
export function alvoDe(cena: CenaDoSinal, tema: string): Alvo {
  const forma = (lado = 0): Alvo => ({ tipo: 'forma', tema, lado });
  const momento = momentoDe(cena);
  if (momento === 'som') return forma();
  if (momento) return { tipo: 'gravura', nome: doTema(tema).objetos[momento], lado: 0 };
  switch (cena.tipo) {
    case 'objeto':
      return { tipo: 'gravura', nome: `objeto:${cena.nome}`, lado: 0 };
    case 'desenho':
      return { tipo: 'gravura', nome: cena.nome, lado: 0 };
    case 'duo':
      return cena.objeto ? { tipo: 'gravura', nome: cena.objeto.nome, lado: cena.objeto.lado } : forma(cena.quem);
    case 'texto': {
      const palavras = cena.texto.split(' ');
      const duas = !!cena.duasCores && palavras.length > 1;
      const linhas = duas ? [palavras.slice(0, -1).join(' '), palavras[palavras.length - 1]] : [cena.texto];
      return {
        tipo: 'escrita',
        linhas,
        destaque: duas ? [false, true] : [cena.destaque ? true : null],
        borrao: cena.borrao ?? 0,
        lado: 0,
      };
    }
    case 'colunas':
    case 'memoria':
    case 'mapa':
    case 'medida':
      return { tipo: 'grafico', cena, lado: 0 };
    case 'movimento':
      return cena.objeto ? { tipo: 'gravura', nome: `objeto:${cena.objeto}`, lado: 0 } : forma();
    default:
      return forma();
  }
}

export interface Medida {
  x: number;
  y: number;
  /** Quantos pixels vale 1 na conta da forma. */
  escala: number;
  /** Metade da largura e da altura em que ela pode aparecer. */
  mw: number;
  mh: number;
}
/** Até onde vai a forma mais larga (`formas/`), e a mais alta. */
const FORMA_LARGA = 1.95;
const FORMA_ALTA = 0.73;
/** O maior que um desenho e uma forma chegam numa tela grande: acima disto deixa de ser enfeite e vira parede. */
const MAIOR_DESENHO = 215;
const MAIOR_FORMA = 350;
/** Ao lado de um texto que manda na tela, a cena é um selo: cabe num olhar e não disputa com a legenda. */
const SUTIL = { forma: 92, gravura: 74, escrita: 165 } as const;
/** A distância entre a cena sutil e o texto logo abaixo. */
const RESPIRO = 14;

/** Onde e de que tamanho o alvo cabe no lugar que a tela reservou. Pura. */
export function medidaDoAlvo(
  a: Alvo,
  r: { left: number; top: number; width: number; height: number },
  nuvem: { mx: number; my: number } | null,
  sutil = false,
): Medida {
  if (sutil && a.tipo !== 'grafico') {
    const m = medidaDoAlvo(a, r, nuvem);
    const escala = Math.min(m.escala, SUTIL[a.tipo]);
    /* encosta no texto de baixo, em vez de boiar no meio do vazio */
    const meiaAltura = escala * (a.tipo === 'forma' ? FORMA_ALTA : (nuvem?.my ?? 1));
    return { ...m, escala, y: Math.max(m.y, r.top + r.height - meiaAltura - RESPIRO) };
  }
  const meia = a.lado ? 2 : 1;
  const w = r.width / meia;
  const x = r.left + r.width / 2 + (a.lado * r.width) / 4;
  const y = r.top + r.height / 2;
  const base = { x, y, mw: w / 2, mh: r.height / 2 };
  if (a.tipo === 'forma') {
    /* em lugar estreito a forma passa um pouco da beira e se apaga ali: melhor que encolher até sumir */
    const pelaLargura = (w / 2 / FORMA_LARGA) * (w < 560 ? 1.55 : 1.12);
    return { ...base, escala: Math.min((r.height / 2 / FORMA_ALTA) * 0.96, pelaLargura, MAIOR_FORMA) };
  }
  if (!nuvem) return { ...base, escala: 1 };
  const grafico = a.tipo === 'grafico' && a.cena.tipo !== 'medida';
  const folga = grafico ? 1 : a.tipo === 'escrita' ? 0.86 : 0.88;
  const cabe = Math.min((base.mw * folga) / nuvem.mx, (base.mh * folga) / nuvem.my);
  const teto = grafico ? Infinity : a.tipo === 'escrita' ? 430 : MAIOR_DESENHO;
  return { ...base, escala: Math.min(cabe, teto) };
}
