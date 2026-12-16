/**
 * A PALAVRA PARTIDA: "po rno", "fa zer se xo", "po-rno", "po🍑rno" (change `moderacao-de-saida-v2`, SEC-F3-1).
 *
 * As listas de moderação leem palavras inteiras com `\b`. Um separador no MEIO da palavra (espaço, hífen, ponto, emoji,
 * sublinhado) a parte em duas e nada casa. Duas formas a mais do texto resolvem, e o filtro confere as três:
 *
 *  1. JUNTADA (`juntarSeparadores`): o separador que NÃO é espaço, colado entre duas letras, sai ("po-rno" → "porno").
 *     Hífen e ponto entre letras quase nunca mudam o sentido para as listas ("e-mail" → "email"), então não há guarda.
 *  2. COLAPSADA (`colapsar` + `padraoColapsado`): para o espaço, que separa palavras de verdade. Os espaços saem e o
 *     começo de cada palavra fica MAIÚSCULO ("po rno" → "poRno"); o padrão é reescrito para aceitar letra das duas
 *     caixas e trocar o `\b` por "começo ou fim de palavra" (maiúscula, `?` ou ponta do texto). Assim o casamento
 *     continua alinhado com as palavras do texto: "partes ao" não vira "tesao", porque o "t" está no meio de "partes".
 *
 * O FALSO POSITIVO QUE SOBRA é a junção de duas palavras comuns que formam um termo ("por no saber" → "porno", "via do"
 * → "viado"). Por isso a forma colapsada só vale quando ALGUMA das palavras atravessadas não é palavra comum
 * (`PALAVRAS_COMUNS`, regra em `casaColapsado`): "po rno" barra ("po" e "rno" não são palavras), "por no" e "por
 * natureza" passam. Limite aceito e documentado: quem partir um termo de uma palavra deixando uma metade igual a uma
 * palavra comum ("por no") escapa da forma colapsada.
 *
 * Puro: sem DOM, sem rede.
 */

/**
 * Separadores que não são espaço e não mudam a palavra quando caem entre duas letras: traços (`\p{Pd}`), sublinhado,
 * ponto e os pontos do meio, asterisco, til, sinais, vírgula e dois-pontos colados, barras, e qualquer símbolo
 * (`\p{So}`/`\p{Sk}`: emoji, `^`, crase) ou caractere de uso privado. O apóstrofo NÃO entra: "don't" é lido "don t".
 */
const SEPARADOR_ENTRE_LETRAS = /(?<=[a-z])[\p{Pd}_.·•∙⋅*~+=,:;/\\\p{So}\p{Sk}\p{Co}]+(?=[a-z])/gu;

/** Tira o separador colado entre duas letras ("po-rno", "po.rno", "po🍑rno" → "porno"). Recebe texto já em `base`. */
export function juntarSeparadores(texto: string): string {
  return texto.replace(SEPARADOR_ENTRE_LETRAS, '');
}

/**
 * Palavras curtas e comuns em pt/en/es. Uma junção de palavras que são TODAS daqui não conta na forma colapsada
 * ("por no", "por nada", "via do", "a mas"). Lista curta de propósito: só funcionais e as que formam termo barrado.
 */
const PALAVRAS_COMUNS: ReadonlySet<string> = new Set(
  // pt
  (
    'a o e as os um uma uns umas de da do das dos no na nos nas em por pra pro para com sem se me te lhe lhes ' +
    'que ou mas mais nao sim ja ate ao aos sua seu suas seus meu minha teu tua via nada nem nunca so ha e eu ele ' +
    'ela eles elas voce vc ta to isso isto esse essa este esta aqui ali la bem mal tao tem ter ser foi vai vou ' +
    'noite nome novo nova nossa nosso num numa nenhum nenhuma muito pouco dia ano mes vez hoje ' +
    // en
    'an the to of in on at by for is it as or and but be he she we my you your his her its not do if up us ' +
    'are was so no yes all any can has had have how who why what when where this that then than there here ' +
    // es
    'el la los las lo un una y de del en por para con sin te le les que ni mas ya muy su sus tu tus mi mis es al ' +
    'yo nos les hay fue ser son ese esa este esta aqui alli bien mal tan'
  )
    .split(' ')
    .filter(Boolean),
);

/** O texto colapsado e onde cada palavra dele começa e termina. */
export interface TextoColapsado {
  texto: string;
  palavras: ReadonlyArray<{ ini: number; fim: number; palavra: string }>;
}

/**
 * Colapsa o texto JÁ NORMALIZADO (`normalizar`: minúsculo, uma palavra por espaço, `?` solto). Cada palavra começa em
 * maiúscula e os espaços saem ("como co mprar" → "ComoCoMprar"). Palavra que começa em dígito ("13") mantém um espaço
 * antes, para a borda continuar visível; o `?` fica como está.
 */
export function colapsar(normalizado: string): TextoColapsado {
  let texto = '';
  const palavras: Array<{ ini: number; fim: number; palavra: string }> = [];
  for (const p of normalizado.split(' ')) {
    if (!p) continue;
    if (p === '?') {
      texto += '?';
      continue;
    }
    if (/^[0-9]/.test(p)) texto += ' ';
    const ini = texto.length;
    texto += p[0].toUpperCase() + p.slice(1);
    palavras.push({ ini, fim: texto.length, palavra: p });
  }
  return { texto, palavras };
}

/* Começo ou fim de palavra no texto colapsado: antes não é letra/dígito (ponta, espaço, `?`), ou depois não é letra
   minúscula/dígito (ponta, `?`, ou a maiúscula que abre a palavra seguinte). */
const BORDA = '(?:(?<![a-zA-Z0-9])|(?![a-z0-9]))';

/**
 * Reescreve um padrão das listas (escrito para o texto normalizado) para o texto colapsado: letra vira `[xX]`, faixa de
 * classe ganha a maiúscula, `\b` vira `BORDA`, o espaço fica opcional, `\w*` (o resto da MESMA palavra) só anda em
 * minúscula e `\w+` (uma palavra a mais) é uma palavra colapsada inteira, do começo marcado ao fim. Os padrões das listas só usam classes simples
 * (`[ao]`, `[^?]`); `\d`, `\?` e os grupos passam como estão.
 */
function padraoColapsado(re: RegExp): RegExp {
  const f = re.source;
  let out = '';
  let emClasse = false;
  for (let i = 0; i < f.length; i++) {
    const c = f[i];
    if (c === '\\') {
      const esc = f.slice(i, i + 2);
      i++;
      if (emClasse) out += esc;
      else if (esc === '\\b') out += BORDA;
      else if (esc === '\\w' && f[i + 1] === '+') {
        /* Uma palavra INTEIRA: começa na maiúscula (ou no espaço antes do dígito) e segue em minúscula. Começo marcado
           de propósito: "[a-zA-Z0-9][a-z0-9]*" repetido partiria uma sequência minúscula longa de muitas formas
           (retrocesso cúbico, ReDoS). */
        out += '(?:[A-Z][a-z0-9]*| [0-9][a-z0-9]*)';
        i++;
      } else if (esc === '\\w') out += '[a-z0-9]';
      else out += esc;
      continue;
    }
    if (emClasse) {
      if (c === ']') emClasse = false;
      if (/[a-z]/.test(c) && f[i + 1] === '-' && /[a-z]/.test(f[i + 2] ?? '')) {
        out += `${c}-${f[i + 2]}${c.toUpperCase()}-${f[i + 2].toUpperCase()}`;
        i += 2;
        continue;
      }
      out += /[a-z]/.test(c) ? c + c.toUpperCase() : c;
      continue;
    }
    if (c === '[') {
      emClasse = true;
      out += c;
    } else if (c === ' ') out += ' ?';
    // Os padrões não usam grupo nomeado (`(?<nome>`): toda letra fora de escape e de classe é literal.
    else if (/[a-z]/.test(c)) out += `[${c}${c.toUpperCase()}]`;
    else out += c;
  }
  return new RegExp(out, 'g');
}

/** As palavras que o trecho `[ini, fim)` toca. Busca binária: num texto longo, os casamentos recusados não somam O(n²). */
function palavrasEntre(palavras: TextoColapsado['palavras'], ini: number, fim: number): TextoColapsado['palavras'] {
  let lo = 0;
  let hi = palavras.length;
  while (lo < hi) {
    const meio = (lo + hi) >> 1;
    if (palavras[meio].fim <= ini) lo = meio + 1;
    else hi = meio;
  }
  let j = lo;
  while (j < palavras.length && palavras[j].ini < fim) j++;
  return palavras.slice(lo, j);
}

/** Um padrão das listas pronto para a forma colapsada. `termo`: o padrão é UMA palavra (sem espaço na fonte). */
export interface PadraoColapsado {
  re: RegExp;
  termo: boolean;
}

/** `padraoColapsado` com o tipo do padrão (termo de uma palavra ou frase). */
export function prepararColapsado(re: RegExp): PadraoColapsado {
  return { re: padraoColapsado(re), termo: !re.source.includes(' ') };
}

/**
 * Casa um padrão colapsado no texto colapsado. O casamento dentro de UMA palavra vale sempre. O que atravessa palavras
 * passa pela guarda das palavras comuns:
 *  - TERMO de uma palavra ("porn", "viado"): nenhuma das palavras atravessadas pode ser comum. "po rno" barra; "por
 *    natureza" (que daria "porn…") e "via do" passam;
 *  - FRASE ("fazer sexo", "how to buy weed"): basta uma das palavras atravessadas não ser comum.
 */
export function casaColapsado(c: TextoColapsado, { re, termo }: PadraoColapsado): boolean {
  re.lastIndex = 0;
  for (const m of c.texto.matchAll(re)) {
    if (!m[0]) continue;
    const ini = m.index;
    const fim = ini + m[0].length;
    const tocadas = palavrasEntre(c.palavras, ini, fim);
    if (tocadas.length <= 1) return true;
    const comum = (p: { palavra: string }) => PALAVRAS_COMUNS.has(p.palavra);
    if (termo ? !tocadas.some(comum) : !tocadas.every(comum)) return true;
  }
  return false;
}
