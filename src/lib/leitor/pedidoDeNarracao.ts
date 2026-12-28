/** "Ouvir" na estante: o próximo leitor que abrir este livro já começa narrando. Vale uma vez. */
let pedido: string | null = null;
export const pedirNarracao = (livroId: string): void => void (pedido = livroId);
export function atenderNarracao(livroId: string): boolean {
  const era = pedido;
  pedido = null;
  /* O leitor chama o livro do catálogo de `cat:<id>`; a estante, só de `<id>`. */
  return !!era && (era === livroId || livroId === `cat:${era}`);
}
