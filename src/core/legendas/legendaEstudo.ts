/**
 * A LEGENDA FLUTUANTE V2, "MODO ESTUDO" (openspec `legenda-flutuante-v2`, direção C escolhida pelo dono em 28/11/2026), em
 * regra pura: que tamanho a janela tem (P, M, G), quantas falas a lista mostra, que letra, que controles cabem no topo, que
 * marca cada palavra ganha e como a lista "Palavras desta sessão" cresce.
 *
 * Sem DOM e sem React (`src/core`): a janela da Document PiP, o painel dentro do app e os testes leem daqui as mesmas
 * respostas. A flag `legenda_flutuante_v2` decide se isto é usado; desligada, nada daqui roda.
 */
import type { Tamanho } from './janelaFlutuante';

/** P = 320×180 (a pequena), M = 480×270, G = 640×360 em diante (cabe a coluna de palavras). */
export type TamanhoDoEstudo = 'P' | 'M' | 'G';

/** O tamanho com que a janela abre na primeira vez (o M dos protótipos). Depois vale o que a pessoa deixou. */
export const ABERTURA_DO_ESTUDO: Readonly<Tamanho> = { largura: 480, altura: 270 };

/** Abaixo destas medidas, a janela é a pequena: só a fala atual e a anterior. */
const PEQUENA = { largura: 400, altura: 220 } as const;
/** A partir destas, a janela é a grande: as palavras viram coluna ao lado da lista. */
const GRANDE = { largura: 600, altura: 320 } as const;

/** O tamanho da janela pelo tamanho real dela. Sem medida (antes do primeiro quadro), o M. */
export function tamanhoDoEstudo(t: Tamanho | null | undefined): TamanhoDoEstudo {
  if (!t || t.largura <= 0 || t.altura <= 0) return 'M';
  if (t.largura < PEQUENA.largura || t.altura < PEQUENA.altura) return 'P';
  if (t.largura >= GRANDE.largura && t.altura >= GRANDE.altura) return 'G';
  return 'M';
}

/** Quantas falas a lista guarda. Na pequena, só a atual e a anterior (o contra da direção C na janela de 320×180). */
export const MAX_FALAS_NA_LISTA = 60;
export function falasNaLista(tam: TamanhoDoEstudo): number {
  return tam === 'P' ? 2 : MAX_FALAS_NA_LISTA;
}

/** A escala da letra que a pessoa escolhe (+ e −), de 80% a 150%. */
export const ESCALA = { min: 0.8, max: 1.5, passo: 0.1, padrao: 1 } as const;

export function normalizarEscala(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : ESCALA.padrao;
  return Math.round(Math.min(ESCALA.max, Math.max(ESCALA.min, n)) * 10) / 10;
}

export function proximaEscala(atual: number, passo: 1 | -1): number {
  return normalizarEscala(normalizarEscala(atual) + passo * ESCALA.passo);
}

/** A letra-base do original e da tradução, em px, por tamanho. O celular tem a dele (lido de perto, no dedo). */
const LETRA: Readonly<Record<TamanhoDoEstudo | 'celular', { original: number; traducao: number }>> = {
  P: { original: 16, traducao: 15 },
  M: { original: 16, traducao: 15 },
  G: { original: 17.5, traducao: 16 },
  celular: { original: 17, traducao: 16 },
};
/** Nunca abaixo disto, mesmo com a escala no mínimo: a legenda tem de ser lida. */
const LETRA_MINIMA = 14;

export function letraDoEstudo(
  tam: TamanhoDoEstudo | 'celular',
  escala: number,
): { original: number; traducao: number } {
  const base = LETRA[tam];
  const k = normalizarEscala(escala);
  const px = (n: number) => Math.max(LETRA_MINIMA, Math.round(n * k * 2) / 2);
  return { original: px(base.original), traducao: px(base.traducao) };
}

/** Os controles do topo. Nunca mais de quatro à vista: a letra, os atalhos e "Voltar ao Frasy" ficam no "Mais". */
export type ControleDoTopo = 'pausar' | 'palavras' | 'mais' | 'fechar';
export const MAX_CONTROLES_A_VISTA = 4;

/** Na grande (e no celular, com as fichas no rodapé) as palavras já estão à vista: o botão delas sai. */
export function controlesDoTopo(tam: TamanhoDoEstudo, celular = false): ControleDoTopo[] {
  const comPalavras = !celular && tam !== 'G';
  return comPalavras ? ['pausar', 'palavras', 'mais', 'fechar'] : ['pausar', 'mais', 'fechar'];
}

/** A coluna "Palavras desta sessão" ao lado da lista (só na grande; na estreita é gaveta, no celular são fichas). */
export function palavrasEmColuna(tam: TamanhoDoEstudo, celular = false): boolean {
  return !celular && tam === 'G';
}

/**
 * A MARCA DA PALAVRA na lista, pela força dela no vocabulário da pessoa: pontilhado = nova, tracejado = aprendendo,
 * contínuo = você sabe (forma, não só cor). Com a flag `forca_na_legenda`, a marca sai da força 1 a 4 do cartão; sem
 * ela, da etiqueta de hoje. Palavra ignorada ou sem etiqueta: sem marca.
 */
export type MarcaDaPalavra = 'nova' | 'aprendendo' | 'sabe';

export function marcaDaPalavra(etiqueta: string | undefined, forca: number | undefined): MarcaDaPalavra | undefined {
  if (forca !== undefined) return forca <= 1 ? 'nova' : forca >= 4 ? 'sabe' : 'aprendendo';
  if (etiqueta === 'nova-para-voce' || etiqueta === 'salva') return 'nova';
  if (etiqueta === 'aprendendo') return 'aprendendo';
  if (etiqueta === 'dominada' || etiqueta === 'conhecida') return 'sabe';
  return undefined;
}

/** A legenda das marcas no topo: some na pequena; na média fica sem o "você sabe" (o que pede atenção vem primeiro). */
export function marcasNaLegenda(tam: TamanhoDoEstudo, celular = false): MarcaDaPalavra[] {
  if (tam === 'P') return [];
  if (tam === 'M' || celular) return ['nova', 'aprendendo'];
  return ['nova', 'aprendendo', 'sabe'];
}

/** Uma palavra de "Palavras desta sessão". Só na memória da janela: nada disto é gravado nem enviado. */
export interface PalavraDaSessao {
  /** A chave (minúsculas, sem pontuação) que junta "Goal" e "goal". */
  chave: string;
  palavra: string;
  lang?: string;
  /** A fala de onde veio (é dela que o salvar tira o idioma e o exemplo). */
  frase: string;
  marca: MarcaDaPalavra;
}

export const LIMITE_DE_PALAVRAS_DA_SESSAO = 40;

/** A palavra entra no topo da lista (a mais recente primeiro), sem repetir, e a lista não passa do limite. */
export function juntarPalavraDaSessao(
  lista: readonly PalavraDaSessao[],
  nova: PalavraDaSessao,
  limite = LIMITE_DE_PALAVRAS_DA_SESSAO,
): PalavraDaSessao[] {
  if (!nova.chave) return [...lista];
  const sem = lista.filter((p) => p.chave !== nova.chave);
  return [nova, ...sem].slice(0, limite);
}

export function chaveDaPalavraDaSessao(palavra: string): string {
  return palavra.toLocaleLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

/** A lista está no fim (seguindo a fala)? Uma folga de alguns px: rolar até "quase o fim" conta como fim. */
export function estaNoFim(
  medidas: { scrollHeight: number; scrollTop: number; clientHeight: number },
  folga = 24,
): boolean {
  return medidas.scrollHeight - medidas.scrollTop - medidas.clientHeight < folga;
}
