/**
 * NÚMERO INTEIRO POR EXTENSO em espanhol, francês e italiano, para a voz (de 0 a 999.999). A Supertonic 3 lê bem a prosa nesses
 * idiomas, mas erra o ano escrito em algarismos ("1987" saía como outro número, medido em 28/12/2026). Puro. O português tem o
 * módulo dele (`numerosPt.ts`), com gênero, data e moeda.
 */
export type IdiomaComExtenso = 'es' | 'fr' | 'it';

const ES =
  'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(
    ' ',
  );
const ES_DEZENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const ES_CENTENAS =
  ' ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos'.split(' ');

function es(n: number): string {
  if (n < 30) return ES[n];
  if (n < 100) return ES_DEZENAS[Math.floor(n / 10)] + (n % 10 ? ` y ${ES[n % 10]}` : '');
  if (n === 100) return 'cien';
  if (n < 1000) return ES_CENTENAS[Math.floor(n / 100)] + (n % 100 ? ` ${es(n % 100)}` : '');
  const mil = Math.floor(n / 1000);
  /* Antes de "mil", o "uno" do fim encurta: "veintiún mil", "treinta y un mil". */
  const quantos =
    mil === 1
      ? ''
      : `${es(mil)
          .replace(/veintiuno$/, 'veintiún')
          .replace(/uno$/, 'un')} `;
  return `${quantos}mil${n % 1000 ? ` ${es(n % 1000)}` : ''}`;
}

const FR =
  'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf'.split(
    ' ',
  );
const FR_DEZENAS = [
  '',
  '',
  'vingt',
  'trente',
  'quarante',
  'cinquante',
  'soixante',
  'soixante',
  'quatre-vingt',
  'quatre-vingt',
];

function fr(n: number): string {
  if (n < 20) return FR[n];
  if (n < 100) {
    const d = Math.floor(n / 10);
    /* 70 a 79 e 90 a 99 contam a partir da dezena anterior: soixante-dix, quatre-vingt-onze. */
    const resto = d === 7 || d === 9 ? n - (d - 1) * 10 : n % 10;
    if (!resto) return FR_DEZENAS[d] + (d === 8 ? 's' : '');
    if ((resto === 1 || resto === 11) && d < 8) return `${FR_DEZENAS[d]} et ${FR[resto]}`;
    return `${FR_DEZENAS[d]}-${FR[resto]}`;
  }
  if (n < 1000) {
    const c = Math.floor(n / 100);
    const cem = c === 1 ? 'cent' : `${FR[c]} cent${n % 100 ? '' : 's'}`;
    return n % 100 ? `${cem} ${fr(n % 100)}` : cem;
  }
  const mil = Math.floor(n / 1000);
  const quantos = mil === 1 ? '' : `${fr(mil).replace(/(vingt|cent)s$/, '$1')} `;
  return `${quantos}mille${n % 1000 ? ` ${fr(n % 1000)}` : ''}`;
}

const IT =
  'zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove'.split(
    ' ',
  );
const IT_DEZENAS = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta'];

function itJunto(n: number): string {
  if (n < 20) return IT[n];
  if (n < 100) {
    const dezena = IT_DEZENAS[Math.floor(n / 10)];
    const u = n % 10;
    if (!u) return dezena;
    return (u === 1 || u === 8 ? dezena.slice(0, -1) : dezena) + IT[u];
  }
  if (n < 1000) {
    const c = Math.floor(n / 100);
    return `${c === 1 ? '' : IT[c]}cento${n % 100 ? itJunto(n % 100) : ''}`;
  }
  const mil = Math.floor(n / 1000);
  return `${mil === 1 ? 'mille' : `${itJunto(mil)}mila`}${n % 1000 ? itJunto(n % 1000) : ''}`;
}
/** O "tre" no fim de um número composto leva acento: ventitré. */
const it = (n: number) => (n > 3 ? itJunto(n).replace(/tre$/, 'tré') : itJunto(n));

const POR_IDIOMA: Record<IdiomaComExtenso, (n: number) => string> = { es, fr, it };
export const temExtenso = (idioma: string): idioma is IdiomaComExtenso =>
  Object.prototype.hasOwnProperty.call(POR_IDIOMA, idioma);

/** Troca os inteiros soltos do texto por palavras. Decimal, código e número colado em letra ficam como estão. */
export function numerosDoTexto(texto: string, idioma: IdiomaComExtenso): string {
  return texto.replace(/(?<![\p{L}\p{N}_.,/:-])(\d{1,6})(?![\p{L}\p{N}_%/:ºª°]|[.,-]\d)/gu, (_, n: string) =>
    POR_IDIOMA[idioma](Number(n)),
  );
}
