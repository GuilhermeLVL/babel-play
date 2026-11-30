/**
 * CORREÇÃO DETERMINÍSTICA DE NOMES E VOCABULÁRIO DA FALA (openspec `rota-inteligente-valendo` 3.1, antiga Q.7).
 *
 * O reconhecimento no aparelho erra a GRAFIA de nomes próprios e de termos que a conversa repete ("Marcelo" sai
 * "Marcello" numa fala e "Marselo" noutra). Aqui a correção é por REGRA, sem modelo, sem rede e sem acaso: a mesma
 * entrada dá sempre a mesma saída. Ela só corrige quando tem CERTEZA, e na dúvida deixa o texto como veio: um falso
 * positivo (trocar uma palavra certa por outra) é pior do que um erro de grafia que ficou.
 *
 * AS DUAS REGRAS
 *  1. VARIANTES CONHECIDAS (`variantes`): uma grafia errada já vista → a certa. Troca de palavra inteira, sem caixa nem
 *     acento, preservando a caixa de quem escreveu ("MARSELO" → "MARCELO", "marselo" → "marcelo").
 *  2. NOMES DA CONVERSA (`nomes`): um token com inicial MAIÚSCULA no meio de uma frase e a UMA edição de um nome que a
 *     própria conversa já escreveu de outro jeito (o nome canônico) vira o canônico.
 *
 * O QUE NUNCA SE CORRIGE (as travas de falso positivo, `tests/correcaoDeNomes.test.ts`):
 *  - palavra no começo de frase (a maiúscula ali não diz nada: "Casa" e "Cada" são palavras de verdade);
 *  - token curto (menos de 5 letras) ou o nome canônico curto (menos de 5): "Ana" × "Ani" é ambíguo demais;
 *  - token que já é um nome canônico, ou que é palavra comum (`ehComum`) ou está em `preservar`;
 *  - mais de um candidato a canônico à mesma distância (ambíguo);
 *  - candidato com inicial diferente (o erro do reconhecimento raramente troca a primeira letra);
 *  - número, endereço, e-mail, hashtag, sigla em maiúsculas.
 *
 * PURO: sem DOM, sem relógio, sem rede, sem estado. Não altera o que recebe.
 */

export interface TrocaDeNome {
  de: string;
  para: string;
  regra: 'variante' | 'nome-da-conversa';
}

export interface OpcoesDaCorrecao {
  /** Grafia errada já conhecida → certa. A chave é comparada sem caixa nem acento. */
  variantes?: Readonly<Record<string, string>>;
  /** Nomes canônicos desta conversa (a regra 2). */
  nomes?: readonly string[];
  /** Palavra comum do idioma: nunca é corrigida pela regra 2. Padrão: nenhuma (a inicial maiúscula é a trava). */
  ehComum?: (palavraSemCaixa: string) => boolean;
  /** Palavras que ficam como vieram, em qualquer regra. */
  preservar?: readonly string[];
}

const MIN_LETRAS = 5;

/** Sem caixa e sem acento: a chave de comparação. */
export function chaveDeNome(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Distância de edição de Damerau (inserção, remoção, troca e troca de duas letras vizinhas), cortada em `teto`. */
export function distanciaDeEdicao(a: string, b: string, teto = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > teto) return teto + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + custo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

const TOKEN = /[\p{L}][\p{L}'’-]*/gu;
/** Pedaço que não se mexe: endereço, e-mail, hashtag, menção e número. */
const INTOCAVEL = /(?:https?:\/\/\S+|www\.\S+|\S+@\S+\.\S+|[#@]\S+|\d[\d.,:/-]*)/gu;

const ehMaiuscula = (c: string): boolean => c !== c.toLowerCase() && c === c.toUpperCase();
const ehSigla = (t: string): boolean => t.length > 1 && t === t.toUpperCase() && t !== t.toLowerCase();

/** Aplica a caixa de `modelo` à palavra `certa`. */
function comACaixaDe(modelo: string, certa: string): string {
  if (ehSigla(modelo)) return certa.toUpperCase();
  if (modelo === modelo.toLowerCase()) return certa.toLowerCase();
  return certa;
}

/** A palavra em `indice` abre uma frase? (início do texto, ou depois de `.`, `!`, `?`, `…` ou quebra de linha) */
function inicioDeFrase(texto: string, indice: number): boolean {
  let k = indice - 1;
  while (k >= 0 && /[ \t"“«([¡¿'‘—-]/.test(texto[k])) k--;
  return k < 0 || /[.!?…\n]/.test(texto[k]);
}

function dentroDeIntocavel(intervalos: readonly [number, number][], i: number): boolean {
  return intervalos.some(([a, b]) => i >= a && i < b);
}

/**
 * Corrige o texto. Devolve o texto novo e a lista de trocas (vazia = nada mudou, e o texto é o mesmo objeto de entrada).
 */
export function corrigirNomes(texto: string, opcoes: OpcoesDaCorrecao = {}): { texto: string; trocas: TrocaDeNome[] } {
  const variantes = new Map<string, string>();
  for (const [errada, certa] of Object.entries(opcoes.variantes ?? {})) {
    const k = chaveDeNome(errada);
    // Uma variante igual à certa, ou vazia, não é correção.
    if (k && k !== chaveDeNome(certa)) variantes.set(k, certa);
  }
  const canonicos = [...new Set((opcoes.nomes ?? []).map((n) => n.trim()).filter((n) => n.length >= MIN_LETRAS))];
  const preservar = new Set((opcoes.preservar ?? []).map(chaveDeNome));
  const ehComum = opcoes.ehComum ?? (() => false);
  if (!texto || (variantes.size === 0 && canonicos.length === 0)) return { texto, trocas: [] };

  const intocaveis: [number, number][] = [];
  for (const m of texto.matchAll(INTOCAVEL)) intocaveis.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);

  const trocas: TrocaDeNome[] = [];
  let saida = '';
  let fim = 0;
  for (const m of texto.matchAll(TOKEN)) {
    const token = m[0];
    const i = m.index ?? 0;
    if (dentroDeIntocavel(intocaveis, i)) continue;
    const chave = chaveDeNome(token);
    if (preservar.has(chave)) continue;

    let certa: string | null = null;
    let regra: TrocaDeNome['regra'] = 'variante';
    const conhecida = variantes.get(chave);
    if (conhecida) {
      certa = comACaixaDe(token, conhecida);
    } else if (
      canonicos.length > 0 &&
      !ehSigla(token) &&
      token.length >= MIN_LETRAS &&
      ehMaiuscula(token[0]) &&
      !ehComum(chave) &&
      !inicioDeFrase(texto, i)
    ) {
      // A mesma palavra sem o acento ou a cedilha que o nome tem ("Goncalo" → "Gonçalo"), ou a UMA edição de distância.
      const candidatos = canonicos.filter((c) => {
        const k = chaveDeNome(c);
        return k[0] === chave[0] && distanciaDeEdicao(k, chave, 1) <= 1;
      });
      const iguais = candidatos.filter((c) => chaveDeNome(c) === chave);
      const escolhidos = iguais.length > 0 ? iguais : candidatos;
      if (escolhidos.length === 1) {
        certa = escolhidos[0];
        regra = 'nome-da-conversa';
      }
    }
    if (!certa || certa === token) continue;
    saida += texto.slice(fim, i) + certa;
    fim = i + token.length;
    trocas.push({ de: token, para: certa, regra });
  }
  if (trocas.length === 0) return { texto, trocas };
  return { texto: saida + texto.slice(fim), trocas };
}

/**
 * Os nomes que a conversa escreveu: tokens com inicial maiúscula no MEIO da frase (não no começo) e de 5 letras ou mais.
 * A grafia que aparece mais vezes é a canônica (empate: a primeira vista). Só vale a partir de `minimo` ocorrências da
 * mesma grafia, para que um erro único não vire "o nome".
 */
export function nomesDoTexto(textos: readonly string[], minimo = 2): string[] {
  const contagem = new Map<string, { n: number; ordem: number }>();
  let ordem = 0;
  for (const texto of textos) {
    const intocaveis: [number, number][] = [];
    for (const m of texto.matchAll(INTOCAVEL)) intocaveis.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
    for (const m of texto.matchAll(TOKEN)) {
      const t = m[0];
      const i = m.index ?? 0;
      if (t.length < MIN_LETRAS || !ehMaiuscula(t[0]) || ehSigla(t) || dentroDeIntocavel(intocaveis, i)) continue;
      if (inicioDeFrase(texto, i)) continue;
      const atual = contagem.get(t);
      if (atual) atual.n++;
      else contagem.set(t, { n: 1, ordem: ordem++ });
    }
  }
  return [...contagem.entries()]
    .filter(([, v]) => v.n >= minimo)
    .sort((a, b) => b[1].n - a[1].n || a[1].ordem - b[1].ordem)
    .map(([nome]) => nome);
}
