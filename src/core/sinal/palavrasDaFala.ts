import { funcionais } from '../leitura/coberturaDoTexto';
import { chaveAtiva } from '../texto/chaveAtiva';
import { baseLang } from '../texto/idioma';

export interface PalavraDaFala {
  /** Sem a pontuação colada. */
  palavra: string;
  /** Onde ela começa no texto. */
  inicio: number;
}

/** Idiomas escritos sem espaço entre as palavras: quem corta é o `Intl.Segmenter`. */
const SEM_ESPACO = new Set(['ja', 'zh', 'th']);
type Cortador = { segment(t: string): Iterable<{ segment: string; index: number; isWordLike?: boolean }> };

function pedacos(texto: string, base: string): { texto: string; inicio: number }[] {
  const Segmenter = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: 'word' }) => Cortador })
    .Segmenter;
  if (SEM_ESPACO.has(base) && Segmenter)
    return [...new Segmenter(base, { granularity: 'word' }).segment(texto)]
      .filter((s) => s.isWordLike)
      .map((s) => ({ texto: s.segment, inicio: s.index }));
  return [...texto.matchAll(/\d+(?:[.,:]\d+)*%?(?![\p{L}\p{N}])|[\p{L}\p{M}\p{N}'’]+/gu)].map((m) => ({
    texto: m[0],
    inicio: m.index,
  }));
}

/**
 * AS PALAVRAS DE UMA FALA QUE PODEM VIRAR DESENHO (openspec `visual-sinal`), na ordem em que são ditas: fora as funcionais
 * ("the", "de") e as de uma letra só. Um número é uma peça inteira ("1,000", "10:30", "50%").
 * Se há desenho para cada uma, quem sabe é `lib/sinal/palavras.ts`.
 */
export function palavrasDaFala(texto: string, lang: string): PalavraDaFala[] {
  const base = baseLang(lang);
  const fora = funcionais(base);
  return pedacos(texto, base)
    .filter(
      (p) => (p.texto.length > 1 || SEM_ESPACO.has(base) || /\d/.test(p.texto)) && !fora.has(chaveAtiva(p.texto, base)),
    )
    .map((p) => ({ palavra: p.texto, inicio: p.inicio }));
}
