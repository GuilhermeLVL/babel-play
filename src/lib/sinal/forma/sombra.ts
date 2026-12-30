import comum from './comum.vert.glsl?raw';
import ponto from './ponto.frag.glsl?raw';
import principal from './principal.vert.glsl?raw';

/**
 * O PROGRAMA DA PLACA DE VÍDEO, montado por par: a forma de onde se sai e a de onde se chega. Cada tema é um arquivo em `formas/`, com o
 * corpo de uma função que diz, para cada grão, o lugar (x, y), o brilho e a cor (0 tinta, 1 destaque, 2 segunda cor). Os pontos nunca
 * passam pelo processador: são cem mil por quadro.
 */
export const SOMBRA_DO_PONTO = ponto;
const SORTEIOS = 'float a=r.x,b=r.y,c=r.z,d=r.w,n=d*2.-1.;';

/** `corpo` nulo = a nuvem de pontos guardada na memória `0` ou `1` (desenho, palavra, gráfico). */
export type Parte = { chave: string; corpo: string } | { chave: '0' | '1'; corpo: null };
const funcao = (nome: string, p: Parte) =>
  `vec4 ${nome}(){${p.corpo === null ? `return materia(w${p.chave},F.${p.chave === '0' ? 'x' : 'y'});` : SORTEIOS + p.corpo}}`;

export const sombraDoPar = (de: Parte, para: Parte): string =>
  [comum, funcao('fA', de), de.chave === para.chave ? 'vec4 fB(){return fA();}' : funcao('fB', para), principal].join(
    '\n',
  );

const arquivos = import.meta.glob<string>('./formas/*.glsl', { query: '?raw', import: 'default' });
export const FORMAS: readonly string[] = Object.keys(arquivos).map((a) => a.slice(9, -5));
const prontas = new Map<string, Promise<string>>();
/** O corpo da forma de um tema; quem não tem a sua usa a da casa. */
export function formaDoTema(tema: string): Promise<string> {
  const nome = FORMAS.includes(tema) ? tema : 'sinal';
  let p = prontas.get(nome);
  if (!p) prontas.set(nome, (p = arquivos[`./formas/${nome}.glsl`]()));
  return p;
}
