/**
 * A NORMALIZAÇÃO DAS LISTAS DE MODERAÇÃO — uma régua só para o servidor e o cliente.
 *
 * Nasceu no filtro da saída do tutor (`server/ai/moderacao/moderarSaidaDoTutor.ts`, change `filtro-tutor-menores`) e
 * mudou para o núcleo com a change `legenda-segura-para-menores`: a legenda e a tradução da captura rodam no navegador e
 * leem as listas pela MESMA régua (acento, leetspeak, letra espaçada, invisíveis). Duas cópias divergiriam com o tempo.
 *
 * Puro: sem DOM, sem rede.
 */
import { juntarSeparadores } from './palavraPartida';

/**
 * Caracteres que não aparecem e separam letras sem parecer ("p", U+2063, "orn"): toda a categoria Unicode Cf (formato:
 * U+00AD, U+200B–U+200F, U+2060–U+2064, U+FEFF, U+180E, as marcas bidi, as TAGS U+E0000…), mais os "brancos" que são
 * LETRA para o Unicode (preenchedores hangul U+115F, U+1160, U+3164, U+FFA0; o braille vazio U+2800) e o CGJ U+034F.
 * Os seletores de variação (U+FE00–U+FE0F, U+E0100…) são marcas (`\p{M}`) e saem com o acento, em `base`.
 * (change `moderacao-de-saida-v2`, SEC-F3-1: a lista fixa de 8 code points deixava passar U+2063 e U+3164.)
 */
export const INVISIVEIS = /[\p{Cf}\u034f\u115f\u1160\u2800\u3164\uffa0]/gu;

/**
 * CONFUSÁVEIS: letras de outro alfabeto que se leem como uma latina ("роrno" com `р` e `о` cirílicos). Tabela ENXUTA,
 * minúsculas aqui e maiúsculas em `CONFUSAVEIS_MAIUSCULOS`, com os homóglifos cirílicos e gregos que se confundem de
 * fato, mais as latinas que o NFKD não decompõe (`ø`, `ł`, `đ`, `ı`, `ß`) e as letras pequenas fonéticas (`ᴘᴏʀɴ`). Sem
 * dependência: a tabela completa do Unicode (confusables.txt) tem milhares de linhas e quase nada que um texto em
 * pt/en/es use para disfarçar.
 */
const CONFUSAVEIS: Readonly<Record<string, string>> = {
  // cirílico
  а: 'a',
  в: 'b',
  е: 'e',
  ё: 'e',
  і: 'i',
  ї: 'i',
  ј: 'j',
  к: 'k',
  м: 'm',
  н: 'h',
  о: 'o',
  п: 'n',
  р: 'p',
  с: 'c',
  т: 't',
  у: 'y',
  х: 'x',
  ь: 'b',
  ѕ: 's',
  һ: 'h',
  ԁ: 'd',
  ԛ: 'q',
  ԝ: 'w',
  ү: 'y',
  ӏ: 'l',
  ɡ: 'g',
  // grego
  α: 'a',
  β: 'b',
  γ: 'y',
  ε: 'e',
  η: 'n',
  ι: 'i',
  κ: 'k',
  μ: 'u',
  ν: 'v',
  ο: 'o',
  ρ: 'p',
  τ: 't',
  υ: 'u',
  χ: 'x',
  ω: 'w',
  ς: 's',
  ϲ: 'c',
  ϳ: 'j',
  // latinas sem decomposição
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ı: 'i',
  ȷ: 'j',
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ð: 'd',
  ɑ: 'a',
  ſ: 's',
  // letras pequenas (small caps) e fonéticas
  ᴀ: 'a',
  ʙ: 'b',
  ᴄ: 'c',
  ᴅ: 'd',
  ᴇ: 'e',
  ɢ: 'g',
  ʜ: 'h',
  ɪ: 'i',
  ᴊ: 'j',
  ᴋ: 'k',
  ʟ: 'l',
  ᴍ: 'm',
  ɴ: 'n',
  ᴏ: 'o',
  ᴘ: 'p',
  ʀ: 'r',
  ꜱ: 's',
  ᴛ: 't',
  ᴜ: 'u',
  ᴠ: 'v',
  ᴡ: 'w',
  ʏ: 'y',
  ᴢ: 'z',
};
/* As maiúsculas que se leem como latina: "Ν" grego é N, mas o minúsculo dele (ν) se lê v; por isso a maiúscula é
   dobrada ANTES de ir para minúsculo. */
const CONFUSAVEIS_MAIUSCULOS: Readonly<Record<string, string>> = {
  // cirílico
  А: 'A',
  В: 'B',
  Е: 'E',
  Ё: 'E',
  І: 'I',
  Ї: 'I',
  Ј: 'J',
  К: 'K',
  М: 'M',
  Н: 'H',
  О: 'O',
  Р: 'P',
  С: 'C',
  Т: 'T',
  У: 'Y',
  Х: 'X',
  Ѕ: 'S',
  Һ: 'H',
  Ԛ: 'Q',
  Ԝ: 'W',
  Ү: 'Y',
  Ӏ: 'I',
  // grego
  Α: 'A',
  Β: 'B',
  Ε: 'E',
  Ζ: 'Z',
  Η: 'H',
  Ι: 'I',
  Κ: 'K',
  Μ: 'M',
  Ν: 'N',
  Ο: 'O',
  Ρ: 'P',
  Τ: 'T',
  Υ: 'Y',
  Χ: 'X',
  Ϲ: 'C',
  Ϳ: 'J',
};
const TODOS_OS_CONFUSAVEIS: Readonly<Record<string, string>> = { ...CONFUSAVEIS, ...CONFUSAVEIS_MAIUSCULOS };
const CONFUSAVEL = new RegExp(`[${Object.keys(TODOS_OS_CONFUSAVEIS).join('')}]`, 'g');

/* Letras-bandeira (U+1F1E6–U+1F1FF, "🇵🇴🇷🇳") viram a letra latina. */
const LETRA_BANDEIRA = /[\u{1f1e6}-\u{1f1ff}]/gu;

/* Dígito de qualquer sistema (`\p{Nd}`: arábico-índico, devanágari, bengali…) que não é ASCII. */
const DIGITO_NAO_ASCII = /(?![0-9])\p{Nd}/gu;
const ehDigito = (cp: number): boolean => /\p{Nd}/u.test(String.fromCodePoint(cp));
const valorDeDigito = new Map<string, string>();
/**
 * O valor de um dígito Unicode. Os `\p{Nd}` vêm em blocos contíguos de 0 a 9 (garantia do Unicode), então o valor é a
 * distância até o começo da sequência contígua, módulo 10. Memorizado: são poucas dezenas de sistemas.
 */
function digitoAscii(d: string): string {
  let v = valorDeDigito.get(d);
  if (v === undefined) {
    const cp = d.codePointAt(0) ?? 0;
    let ini = cp;
    while (ini > 0 && ehDigito(ini - 1)) ini--;
    v = String((cp - ini) % 10);
    valorDeDigito.set(d, v);
  }
  return v;
}

/* Só ASCII: nada a dobrar (o caminho de quase toda resposta em inglês). */
const SO_ASCII = /^\p{ASCII}*$/u;

/**
 * Leva o texto à forma que as listas leem, SEM mudar a caixa das letras latinas: compatibilidade (NFKD: largura cheia,
 * letra matemática, ligadura, letra circulada), sem acento nem seletor de variação (`\p{M}`), sem invisível, confusável
 * cirílico/grego trocado pela latina da mesma caixa e dígito de qualquer sistema em ASCII. O NFKD faz o mesmo mapeamento de
 * compatibilidade do NFKC e ainda separa o acento, que sai em seguida.
 */
export function dobrar(texto: string): string {
  if (SO_ASCII.test(texto)) return texto;
  return texto
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(INVISIVEIS, '')
    .replace(CONFUSAVEL, (c) => TODOS_OS_CONFUSAVEIS[c] ?? c)
    .replace(LETRA_BANDEIRA, (c) => String.fromCharCode(97 + (c.codePointAt(0) ?? 0) - 0x1f1e6))
    .replace(DIGITO_NAO_ASCII, digitoAscii);
}

/** Minúsculo, sem acento, sem invisível, confusável e dígito Unicode dobrados (`dobrar`). */
export function base(texto: string): string {
  /* Dobra ANTES do minúsculo: a maiúscula confusável tem a sua tabela, e o NFKD devolve maiúscula latina de letra
     matemática e numeral romano ("𝐏", "Ⅸ"), que o minúsculo resolve depois. */
  return dobrar(texto).toLowerCase();
}

export const LEET: Readonly<Record<string, string>> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '8': 'b',
  '9': 'g',
  $: 's',
  '€': 'e',
  '@': 'a',
  '!': 'i',
  '|': 'l',
  '(': 'c',
};

/**
 * Leetspeak desfeito só DENTRO de palavra que tem letra (o "10" de "top 10" fica), `!` e `@` só antes de letra ("olá!"
 * não vira "olai"). Com `barras`, também `|` colado em letra ("ki||", "|ittle") e `(` entre letras ("(sexo)" não vira
 * "csexo"): fica de fora da forma principal porque "|porn|" (barra de tabela) viraria "lpornl" e deixaria de casar.
 * Recebe uma palavra já passada por `base`.
 */
export function desfazerLeet(palavra: string, opcoes: { barras?: boolean } = {}): string {
  if (!/[a-z]/.test(palavra)) return palavra;
  const s = palavra.replace(/[01345789$€]|[@!](?=[a-z])/g, (c) => LEET[c] ?? c);
  if (!opcoes.barras) return s;
  return s.replace(/\|+(?=[a-z])|(?<=[a-z])\|+/g, (m) => 'l'.repeat(m.length)).replace(/(?<=[a-z])\((?=[a-z])/g, 'c');
}

/**
 * O texto que as listas leem: leetspeak desfeito (`desfazerLeet`), pontuação vira espaço (o `?` fica: dado pessoal exige
 * pergunta), letras soltas espaçadas juntam ("s e x o", "p.o.r.n") e 3+ letras repetidas viram uma ("porrrn"). Espaço
 * nas pontas para o `\b` da primeira e da última palavra. Com `juntarSeparadores`, o separador colado entre duas letras
 * sai antes ("po-rno" → "porno", `palavraPartida.ts`) e o leetspeak inclui `|` e `(`.
 */
export function normalizar(texto: string, opcoes: { juntarSeparadores?: boolean } = {}): string {
  let s = base(texto);
  const barras = !!opcoes.juntarSeparadores;
  s = s.replace(/\S+/g, (p) => desfazerLeet(p, { barras }));
  if (opcoes.juntarSeparadores) s = juntarSeparadores(s);
  s = s.replace(/[^a-z0-9?]+/g, ' ');
  s = s.replace(/\?/g, ' ? ').replace(/ +/g, ' ');
  s = s.replace(/\b(?:[a-z] ){2,}[a-z]\b/g, (m) => m.replace(/ /g, ''));
  s = s.replace(/([a-z])\1{2,}/g, '$1');
  return ` ${s.trim()} `;
}
