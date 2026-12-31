import { baseLang } from '../../texto/idioma';
import { falaParaTraduzir } from '../outrosJeitos';
import banco from './frasesProntas.json';

/**
 * AS FRASES PRONTAS: o que se diz todo dia ("não entendi", "a conta, por favor"), já escrito no jeito natural e no formal de cada idioma. Sem
 * modelo, sem rede e na hora. O tradutor acerta o sentido, mas não o jeito: "me traz a conta?" ao pé da letra não é o que se diz.
 *
 * SÓ COM A FRASE INTEIRA. A fala limpa tem de ser uma das que estão em `fala` (sem contar pontuação, acento e "por favor"); parecida não serve, porque
 * trocaria o que a pessoa disse. E a frase pronta não acrescenta nada: nem promessa, nem elogio, nem pedido.
 *
 * Primeira leva (30/12/2026), escrita com IA e revisada por IA; FALTA um falante nativo de cada idioma conferir.
 */
export interface FrasePronta {
  natural: string;
  formal: string;
}
type Situacao = { id: string } & Record<string, FrasePronta & { fala?: string[] }>;
const SITUACOES = banco as unknown as Situacao[];

const SOLTAS = /(?<![\p{L}])(?:por favor|please|eu|yo)(?![\p{L}])/giu;
const chave = (fala: string, lang: string): string =>
  falaParaTraduzir(fala, lang)
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(SOLTAS, ' ')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .trim();

const indices = new Map<string, Map<string, Situacao>>();
function indiceDe(lang: string): Map<string, Situacao> {
  let i = indices.get(lang);
  if (!i) {
    i = new Map(SITUACOES.flatMap((s) => (s[lang]?.fala ?? []).map((f) => [chave(f, lang), s] as const)));
    indices.set(lang, i);
  }
  return i;
}

/** A frase pronta para esta fala, no idioma da conversa e no da pessoa (o que ela lê embaixo). */
export function frasePronta(
  fala: string,
  langDaPessoa: string,
  langDaConversa: string,
): { dizer: FrasePronta; pensei: FrasePronta } | null {
  const de = baseLang(langDaPessoa);
  const para = baseLang(langDaConversa);
  if (de === para || fala.length > 120) return null;
  const s = indiceDe(de).get(chave(fala, de));
  return s?.[para] ? { dizer: s[para], pensei: s[de] } : null;
}
