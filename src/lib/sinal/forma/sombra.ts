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
/** A forma e o que ela faz quando a pessoa mexe nela. */
export interface Corpo {
  forma: string;
  toque: string;
}
export type Parte =
  /** `nuvem`: a memória onde está a cena pintada que esta forma faz viver. O corpo a lê em `W`. */
  { chave: string; corpo: Corpo; nuvem?: 0 | 1 } | { chave: '0' | '1'; corpo: null; nuvem?: undefined };
/** A memória que uma parte ocupa, se ocupa. */
export const memoriaDe = (p: Parte | undefined): 0 | 1 | null =>
  !p ? null : p.corpo === null ? (p.chave === '0' ? 0 : 1) : (p.nuvem ?? null);
/** Primeiro a forma, num bloco só dela (os nomes não brigam); por cima, o toque, que recebe cada grão já no lugar em `p`. */
const funcao = (nome: string, p: Parte) =>
  p.corpo === null
    ? `vec4 ${nome}(){return materia(w${p.chave},F.${p.chave === '0' ? 'x' : 'y'});}`
    : `vec4 ${nome}F(){${SORTEIOS}${p.nuvem === undefined ? '' : `vec4 W=w${p.nuvem};W.w*=mix(.68,1.,max(sutil,smoothstep(.45,1.05,L.z/230.)));float mapa=floor(W.z/4.)/63.,co=mod(W.z,4.);vec2 q=W.xy;`}${p.corpo.forma}}\nvec4 ${nome}(){vec4 p=${nome}F();${p.corpo.toque}\nreturn p;}`;

export const sombraDoPar = (de: Parte, para: Parte): string =>
  de.chave === para.chave
    ? [comum, funcao('fA', de), '#define fB fA', principal].join('\n')
    : [comum, funcao('fA', de), funcao('fB', para), principal].join('\n');

const arquivos = import.meta.glob<string>('./formas/*.glsl', { query: '?raw', import: 'default' });
export const FORMAS: readonly string[] = Object.keys(arquivos).map((a) => a.slice(9, -5));
const toques = import.meta.glob<string>('./toques/*.glsl', { query: '?raw', import: 'default' });
export const TOQUES: readonly string[] = Object.keys(toques).map((a) => a.slice(9, -5));
const prontas = new Map<string, Promise<Corpo>>();
/** O corpo da forma de um tema; quem não tem a sua usa a da casa. */
export function formaDoTema(tema: string): Promise<Corpo> {
  const nome = FORMAS.includes(tema) ? tema : 'sinal';
  let p = prontas.get(nome);
  if (!p) {
    p = Promise.all([arquivos[`./formas/${nome}.glsl`](), toques[`./toques/${nome}.glsl`]()]).then(
      ([forma, toque]) => ({
        forma,
        toque,
      }),
    );
    prontas.set(nome, p);
  }
  return p;
}
