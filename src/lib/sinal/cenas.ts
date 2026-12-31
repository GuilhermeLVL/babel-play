import type { NomeDoDesenho } from './desenhos';
import type { Momento } from './forma/temas';

/**
 * O QUE AS PARTÍCULAS MOSTRAM AGORA (openspec `visual-sinal`). Cada tela declara a sua cena e o lugar dela (`CenaSinal`);
 * quem desenha é um palco só, atrás do app (`PalcoSinal`), e por isso a troca de tela é uma transição, não um corte.
 */
export type ObjetoDoSinal =
  | 'controle'
  | 'livro'
  | 'baloes'
  | 'trofeu'
  | 'microfone'
  | 'fone'
  | 'notebook'
  | 'relogio'
  | 'calendario'
  | 'lupa'
  | 'documento'
  | 'lampada'
  | 'mala'
  | 'coracao'
  | 'bandeira'
  | 'ingresso'
  | 'equipe'
  | 'foguete'
  | 'sacola'
  | 'globo'
  | 'casa';
export type FormaDoSinal = 'anel' | 'helice' | 'galaxia' | 'cristal' | 'esfera' | 'nuvem';
export type CenaDoSinal =
  | { tipo: 'onda' }
  | { tipo: 'som' }
  /** Duas pessoas, duas ondas: quem fala agora (`0` = os dois) e de que lado está quem segura o aparelho. */
  | {
      tipo: 'duo';
      quem: -1 | 0 | 1;
      meu: -1 | 1;
      /** O que acabou de ser dito, do lado de quem disse: aquele lado vira o desenho. */
      objeto?: { nome: NomeDoDesenho; lado: -1 | 1 };
    }
  /** `momento`: o que a tela quer dizer com ele, quando o nome não basta (o fone é "ouvir" e também "nada ainda"). */
  | { tipo: 'objeto'; nome: ObjetoDoSinal; momento?: Momento }
  | { tipo: 'desenho'; nome: NomeDoDesenho }
  /** `borrao`: 0 = nítida, 1 = quase poeira. Em Cartões é o quanto a palavra já saiu da memória. */
  | {
      tipo: 'texto';
      texto: string;
      destaque?: boolean;
      borrao?: number;
      /** A última palavra na cor da casa, numa linha só dela. */
      duasCores?: boolean;
    }
  /** Uma coluna por valor; `sel` leva o destaque. O chão é a base do lugar e a mais alta (ou a meta) toca o topo. */
  | { tipo: 'colunas'; valores: number[]; meta: number; sel: number }
  /** A curva da memória, já calculada (`core/learning/curvaDaMemoria.ts`): o lugar inteiro é o gráfico. */
  | { tipo: 'memoria'; linha: [number, number][]; com: number[]; sem: number[]; salto: number }
  /** As palavras num mapa: lugar em fração do espaço (0 a 1) e firmeza (0 a 1) de cada uma. */
  | { tipo: 'mapa'; pontos: [x: number, y: number, firmeza: number][] }
  | { tipo: 'medida'; fracao: number; texto: string }
  /** Uma forma (ou um objeto) com um dos movimentos do motor: o laboratório da tela Estilo. */
  | { tipo: 'movimento'; forma?: FormaDoSinal; objeto?: ObjetoDoSinal; movimento: readonly number[] }
  | { tipo: 'forma'; nome: FormaDoSinal };

export interface Pedido {
  cena: CenaDoSinal;
  /** O elemento que marca o espaço da cena na tela. */
  lugar: HTMLElement;
  /** O volume do som agora (0 a 1), para as cenas que o acompanham. */
  nivel?: () => number;
  /** Em quanto tempo a cena se forma (ms). O objeto que acabou de ser dito vem depressa: a voz não espera. */
  ms?: number;
  /** A cena acompanha um texto que manda na tela (legenda, conversa): pequena, de beira macia e com menos luz. */
  sutil?: boolean;
}

/** O que acabou de acontecer: um gesto do palco, por cima da cena atual. */
export type Reacao = 'errou' | 'lembrou' | 'balancou';

/** QUEM CONTA A UM PALCO O QUE MOSTRAR. O app tem um; a janela flutuante, que é outro documento, tem o dela. */
export interface FonteDeCenas {
  pedir: (quem: symbol, pedido: Pedido) => void;
  largar: (quem: symbol) => void;
  pedida: () => Pedido | null;
  assinar: (f: () => void) => () => void;
  reagir: (r: Reacao) => void;
  assinarReacoes: (f: (r: Reacao) => void) => () => void;
}
export function criarFonteDeCenas(): FonteDeCenas {
  const pilha = new Map<symbol, Pedido>();
  const ouvintes = new Set<() => void>();
  const reacoes = new Set<(r: Reacao) => void>();
  let atual: Pedido | null = null;
  const avisar = () => {
    atual = [...pilha.values()].at(-1) ?? null;
    for (const f of ouvintes) f();
  };
  return {
    pedir: (quem, pedido) => {
      pilha.set(quem, pedido);
      avisar();
    },
    largar: (quem) => {
      if (pilha.delete(quem)) avisar();
    },
    pedida: () => atual,
    assinar: (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    reagir: (r) => reacoes.forEach((f) => f(r)),
    assinarReacoes: (f) => {
      reacoes.add(f);
      return () => reacoes.delete(f);
    },
  };
}
export const CENAS_DO_APP = criarFonteDeCenas();
export const pedirCena = CENAS_DO_APP.pedir;
export const largarCena = CENAS_DO_APP.largar;
export const cenaPedida = CENAS_DO_APP.pedida;
export const assinarCenas = CENAS_DO_APP.assinar;
export const reagirNoPalco = CENAS_DO_APP.reagir;
export const assinarReacoes = CENAS_DO_APP.assinarReacoes;

/** Palavra comprida vira risco: acima disto a tela mostra o texto, e o palco, nada. */
const LETRAS_NO_PALCO = 18;
export const cabeNoPalco = (texto: string | null | undefined): texto is string =>
  !!texto && texto.length <= LETRAS_NO_PALCO;

/* ── O SOM QUE ESTÁ ENTRANDO, medido por quem captura (`LiveCapture`) ─────────── */
let nivel: (() => number) | null = null;
export function informarNivelDoSom(f: (() => number) | null): void {
  nivel = f;
}
/** O volume de agora (0 a 1). Sem captura, silêncio: a onda nunca finge. */
export const nivelDoSom = (): number => nivel?.() ?? 0;

/* ── SEM PALCO: este aparelho não tem WebGL 2, e as telas desenham a cena parada (`CenaParada`) ── */
let faltaPalco = false;
const ouvintesDaFalta = new Set<() => void>();
export function informarFaltaDePalco(falta: boolean): void {
  if (falta === faltaPalco) return;
  faltaPalco = falta;
  for (const f of ouvintesDaFalta) f();
}
export const semPalco = (): boolean => faltaPalco;
export function assinarFaltaDePalco(f: () => void): () => void {
  ouvintesDaFalta.add(f);
  return () => ouvintesDaFalta.delete(f);
}
