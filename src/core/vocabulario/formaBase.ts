/**
 * PALAVRAS CONHECIDAS POR FORMA BASE (openspec `modelo-do-aluno-e-dados` 6.3): `run`, `runs` e `running` contam UMA.
 *
 * A forma base vem de duas fontes, nesta ordem:
 *   1. o mapa forma→lema do pacote do idioma (`public/glosas/<idioma>-pt.json`, campo `formas`, Wikidata Lexemes CC0), que é
 *      exato quando existe;
 *   2. as regras pequenas de `texto/lemas.ts`, que são ESPECULATIVAS (`news` → `new`). Por isso uma regra só junta duas formas
 *      quando o candidato que ela propõe É, ele mesmo, uma das palavras da pessoa: nunca se inventa uma forma base que a pessoa
 *      não tem. O resultado honesto é "no máximo isto", nunca "pelo menos aquilo".
 *
 * Puro: sem rede, sem DOM. O mapa entra por argumento.
 */
import { candidatosDeLema, normalizarConsulta } from '../texto/lemas';

export type MapaDeFormas = Readonly<Record<string, string>>;

/** A chave de comparação de uma palavra: sem pontuação nas bordas e em minúscula. */
const chaveDe = (palavra: string): string => normalizarConsulta(palavra).toLowerCase();

/**
 * A forma base de `palavra` dentro do conjunto de palavras da pessoa: a do mapa, se houver; senão o primeiro candidato das
 * regras que a pessoa também tem; senão a própria palavra.
 */
export function formaBaseDe(
  palavra: string,
  lang: string,
  conhecidas: ReadonlySet<string>,
  formas?: MapaDeFormas,
): string {
  const chave = chaveDe(palavra);
  if (!chave) return '';
  const doMapa = formas?.[chave];
  if (doMapa) return doMapa.toLowerCase();
  for (const c of candidatosDeLema(chave, lang)) {
    const k = c.toLowerCase();
    if (k !== chave && conhecidas.has(k)) return k;
  }
  return chave;
}

/** Quantas palavras distintas a pessoa conhece, contando as formas de uma mesma forma base como uma só. */
export function contarPorFormaBase(palavras: readonly string[], lang: string, formas?: MapaDeFormas): number {
  const conhecidas = new Set(palavras.map(chaveDe).filter(Boolean));
  const bases = new Set<string>();
  for (const p of conhecidas) bases.add(formaBaseDe(p, lang, conhecidas, formas));
  return bases.size;
}

/** As formas agrupadas por forma base, para a pessoa ver o que foi juntado (`run`: `runs`, `running`). */
export function agruparPorFormaBase(
  palavras: readonly string[],
  lang: string,
  formas?: MapaDeFormas,
): Map<string, string[]> {
  const conhecidas = new Set(palavras.map(chaveDe).filter(Boolean));
  const grupos = new Map<string, string[]>();
  for (const p of [...conhecidas].sort()) {
    const base = formaBaseDe(p, lang, conhecidas, formas);
    const lista = grupos.get(base) ?? [];
    lista.push(p);
    grupos.set(base, lista);
  }
  return grupos;
}
