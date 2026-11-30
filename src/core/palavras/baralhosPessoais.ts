/**
 * BARALHOS PESSOAIS E BANDEIRA DO CARTÃO (openspec `cartoes` 6.2b "mover" e 3.6 "bandeira"; decisões assumidas em 29/11/2026).
 *
 * O baralho de um cartão é a ORIGEM dele (idioma, sessão, Anki, Trilha) e isso não muda. "Mover" quer dizer pôr o cartão num
 * grupo PRÓPRIO da pessoa, um nome que ela escolhe (`baralho_pessoal`), por cima da origem. Sem nome = fora de qualquer grupo.
 * A bandeira é uma cor de 1 a 7 só para marcar: não muda agenda, fila nem jogo.
 *
 * Puro: as mesmas regras no navegador e no servidor (que não confia no cliente).
 */

/** O tamanho máximo do nome de um baralho pessoal. */
export const MAX_NOME_DE_BARALHO = 40;
/** Quantos baralhos pessoais distintos uma conta pode ter. */
export const MAX_BARALHOS_PESSOAIS = 50;

/** As bandeiras, por número (1 a 7). A cor é do CSS; o nome é o que a leitura de tela diz. */
export const BANDEIRAS = [
  { n: 1, nome: 'Vermelha' },
  { n: 2, nome: 'Laranja' },
  { n: 3, nome: 'Verde' },
  { n: 4, nome: 'Azul' },
  { n: 5, nome: 'Rosa' },
  { n: 6, nome: 'Turquesa' },
  { n: 7, nome: 'Roxa' },
] as const;

export const ehBandeiraValida = (n: unknown): n is 1 | 2 | 3 | 4 | 5 | 6 | 7 =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 7;

/**
 * O nome de baralho pessoal já limpo (espaços colapsados), ou `null` se for vazio, longo demais ou tiver caractere de
 * controle. A caixa é preservada (a pessoa escreve como quer), mas a comparação entre nomes ignora caixa: `chaveDoBaralho`.
 */
export function normalizarNomeDeBaralho(bruto: string): string | null {
  const nome = bruto.replace(/\s+/g, ' ').trim();
  if (!nome || nome.length > MAX_NOME_DE_BARALHO) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(nome)) return null;
  return nome;
}

/** A chave para comparar dois nomes (sem caixa e sem acento): "Viagem" e "viagem" são o mesmo baralho. */
export const chaveDoBaralho = (nome: string): string =>
  nome.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');

/** Os baralhos pessoais em uso, com a contagem, do maior para o menor (empate: ordem alfabética). */
export function baralhosEmUso(cartoes: ReadonlyArray<{ baralhoPessoal?: string | null }>): Array<{
  nome: string;
  cartoes: number;
}> {
  const mapa = new Map<string, { nome: string; cartoes: number }>();
  for (const c of cartoes) {
    if (!c.baralhoPessoal) continue;
    const k = chaveDoBaralho(c.baralhoPessoal);
    const atual = mapa.get(k);
    if (atual) atual.cartoes += 1;
    else mapa.set(k, { nome: c.baralhoPessoal, cartoes: 1 });
  }
  return [...mapa.values()].sort((a, b) => b.cartoes - a.cartoes || a.nome.localeCompare(b.nome, 'pt-BR'));
}
