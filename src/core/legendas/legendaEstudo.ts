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
export type ControleDoTopo = 'pausar' | 'palavras' | 'historico' | 'mais' | 'fechar';
export const MAX_CONTROLES_A_VISTA = 4;

/**
 * Na grande (e no celular, com as fichas no rodapé) as palavras já estão à vista: o botão delas sai e o lugar vira o do
 * "Histórico". Nas outras o histórico é o primeiro item do "Mais" (e a tecla H).
 */
export function controlesDoTopo(tam: TamanhoDoEstudo, celular = false): ControleDoTopo[] {
  const comPalavras = !celular && tam !== 'G';
  return comPalavras ? ['pausar', 'palavras', 'mais', 'fechar'] : ['pausar', 'historico', 'mais', 'fechar'];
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

/* ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
 * A V2 PREMIUM (29/11/2026): MODOS PELO FORMATO DA JANELA, a fala que não some antes de dar para ler, o que mostrar e o tema.
 * ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */

/**
 * O MODO DA JANELA pelo formato dela (a PiP se redimensiona; o desenho acompanha):
 *  - `faixa`: baixa e larga (até 120 px de altura, ou 5× mais larga que alta até 200 px): só a fala em exibição, letra grande,
 *    sem topo e sem coluna; os controles numa pílula que aparece ao passar o mouse;
 *  - `alto`: retrato (bem mais alta que larga, até 520 px de largura): a lista numa coluna só, palavras na gaveta;
 *  - `compacto`: pequena (o P): a fala atual e a anterior, topo mínimo;
 *  - `medio`: o M, a lista com gaveta;
 *  - `completo`: grande (o G), a lista e a coluna "Palavras desta sessão".
 */
export type ModoDaJanela = 'faixa' | 'alto' | 'compacto' | 'medio' | 'completo';

export const ALTURA_DA_FAIXA = 120;

export function modoDaJanela(t: Tamanho | null | undefined, celular = false): ModoDaJanela {
  if (celular || !t || t.largura <= 0 || t.altura <= 0) return 'medio';
  const { largura, altura } = t;
  if (altura <= ALTURA_DA_FAIXA || (altura <= 200 && largura / altura >= 5)) return 'faixa';
  if (largura < 520 && altura >= largura * 1.25) return 'alto';
  const tam = tamanhoDoEstudo(t);
  return tam === 'P' ? 'compacto' : tam === 'G' ? 'completo' : 'medio';
}

/** O tamanho (P/M/G) que cada modo usa para a letra e os controles. O alto é uma lista inteira (M), nunca a de duas falas. */
export function tamanhoDoModo(modo: ModoDaJanela): TamanhoDoEstudo {
  if (modo === 'compacto' || modo === 'faixa') return 'P';
  if (modo === 'completo') return 'G';
  return 'M';
}

/** O que a legenda mostra de cada fala. */
export type OQueMostrar = 'os-dois' | 'original' | 'traducao';
export const MOSTRAR: readonly OQueMostrar[] = ['os-dois', 'original', 'traducao'];
export function normalizarMostrar(v: unknown): OQueMostrar {
  return MOSTRAR.includes(v as OQueMostrar) ? (v as OQueMostrar) : 'os-dois';
}

/** O tema: `sistema` segue o app (que segue o sistema); claro e escuro fixam a janela, com contraste AA. */
export type TemaDaLegenda = 'sistema' | 'claro' | 'escuro';
export const TEMAS: readonly TemaDaLegenda[] = ['sistema', 'claro', 'escuro'];
export function normalizarTema(v: unknown): TemaDaLegenda {
  return TEMAS.includes(v as TemaDaLegenda) ? (v as TemaDaLegenda) : 'sistema';
}

/** A opacidade do fundo (só onde há algo atrás dela: dentro do app). De 55% a 100%. */
export const FUNDO = { min: 0.55, max: 1, passo: 0.15, padrao: 1 } as const;
export function normalizarFundo(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : FUNDO.padrao;
  return Math.round(Math.min(FUNDO.max, Math.max(FUNDO.min, n)) * 100) / 100;
}

/**
 * As LINHAS DA FAIXA: com altura para duas (76 px), original e tradução, uma em cima da outra; abaixo disso, só a tradução (a
 * pessoa pode trocar no menu). Sem tradução ainda, a linha dela mostra o original.
 */
export function linhasDaFaixa(altura: number, mostrar: OQueMostrar): Array<'original' | 'traducao'> {
  if (mostrar === 'original') return ['original'];
  if (mostrar === 'traducao') return ['traducao'];
  return altura >= 76 ? ['original', 'traducao'] : ['traducao'];
}

/**
 * A LETRA DA FAIXA: o maior tamanho que cabe na altura (cada linha ocupa 1,25× a letra), entre 15 e 40 px, vezes a escala que a
 * pessoa escolheu para a faixa, sem nunca passar do que cabe.
 */
export function letraDaFaixa(altura: number, linhas: number, escala: number): number {
  const util = Math.max(0, altura - 14);
  const cabe = util / Math.max(1, linhas) / 1.25;
  const base = Math.min(40, Math.max(15, cabe * 0.92));
  return Math.round(Math.max(LETRA_MINIMA, Math.min(cabe, base * normalizarEscala(escala))) * 2) / 2;
}

/**
 * O TEMPO MÍNIMO DE LEITURA de uma fala: 1,5 s mais 55 ms por caractere, entre 2 s e 9 s. A fala só cede o lugar para a
 * próxima depois disto (contado de quando ela, ou a tradução dela, mudou por último): ninguém perde o fim de uma frase porque a
 * seguinte chegou rápido.
 */
export function tempoDeLeitura(texto: string): number {
  const n = texto.trim().length;
  return Math.round(Math.min(9000, Math.max(2000, 1500 + n * 55)));
}

/** Uma fala na fila da faixa: o id, se fechou, o texto (original e tradução) e quando mudou por último. */
export interface FalaNaFila {
  id: string;
  final: boolean;
  texto: string;
  mudouEm: number;
}

/** A fala em exibição na faixa e desde quando. `null` = nenhuma ainda. */
export interface Exibicao {
  id: string | null;
  desde: number;
}

/** Com tanto atraso (falas esperando a vez), a faixa pula para a penúltima: o histórico guarda as que ficaram para trás. */
export const ATRASO_MAXIMO = 3;

/**
 * QUAL FALA A FAIXA MOSTRA AGORA. Sem nada, nenhuma; a que saiu da fila, a última. Na última (a que está sendo falada), fica.
 * Antes dela, a fala em exibição só cede o lugar à seguinte depois do tempo de leitura (contado do mais recente: quando entrou
 * na tela ou quando o texto dela mudou); com a pessoa segurando (mouse por cima), não troca.
 */
export function proximaExibicao(
  fila: readonly FalaNaFila[],
  atual: Exibicao,
  agora: number,
  segurando = false,
): Exibicao {
  if (fila.length === 0) return atual.id === null ? atual : { id: null, desde: agora };
  const i = atual.id === null ? -1 : fila.findIndex((f) => f.id === atual.id);
  if (i < 0) return { id: fila[fila.length - 1].id, desde: agora };
  if (segurando || i === fila.length - 1) return atual;
  const f = fila[i];
  const desde = Math.max(atual.desde, f.mudouEm);
  if (f.final && agora - desde < tempoDeLeitura(f.texto)) return atual;
  let j = i + 1;
  if (fila.length - 1 - j >= ATRASO_MAXIMO) j = fila.length - 2;
  return { id: fila[j].id, desde: agora };
}

/** A busca do histórico: sem acento e sem caixa, em qualquer parte do original ou da tradução. */
export function normalizarBusca(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLocaleLowerCase()
    .trim();
}

export function falaCombina(f: { original: string; traducao?: string }, busca: string): boolean {
  const b = normalizarBusca(busca);
  if (!b) return true;
  return normalizarBusca(`${f.original}\n${f.traducao ?? ''}`).includes(b);
}

/** Há quanto tempo sem som, para o aviso ("Sem som há 30 s"): só a partir de 30 s, e de 10 em 10 (nada pisca a cada segundo). */
export const SEM_SOM_AVISO_MS = 30_000;
export function segundosSemSom(ms: number): number | null {
  if (ms < SEM_SOM_AVISO_MS) return null;
  return Math.floor(ms / 10_000) * 10;
}
