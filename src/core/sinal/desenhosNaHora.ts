/**
 * OS DESENHOS FEITOS NA HORA (openspec `desenhos-que-se-entendem`): número, mês e cor têm regra, então não são arquivo. O nome já
 * diz tudo (`numero:37`, `mes:10`, `cor:d9292b`) e quem pinta é `lib/sinal/pintarNaHora.ts`. As palavras de cada idioma que levam a
 * eles ficam na mesma lista das outras (`public/sinal/palavras`).
 *
 * A gravura tem duas tintas, e a segunda segue o destaque do tema: serve para tudo, menos para ensinar "red". Na `cor:` ela é a cor
 * que a palavra diz, em qualquer tema; o contorno continua na tinta do texto, então o branco aparece no claro e o preto no escuro.
 */
export type DesenhoNaHora = `numero:${string}` | `mes:${number}` | `cor:${string}`;

export const ehNaHora = (nome: string): nome is DesenhoNaHora => /^(?:numero|mes|cor):/.test(nome);

/** A cor que o desenho ensina, ou `undefined` se ele segue o tema. */
export const corDeVerdade = (nome: string): string | undefined =>
  nome.startsWith('cor:') ? `#${nome.slice(4)}` : undefined;
