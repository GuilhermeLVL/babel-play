/**
 * A PERGUNTA DOS CRÉDITOS DE USO (openspec `economia-de-uso`, 2.8; `design.md` D3). Quando a franquia da nuvem acaba e a pessoa tem
 * saldo mas nunca respondeu, o servidor recusa o áudio com `detalhes.perguntarPermissaoDeCreditos`. O gateway registra aqui, e a tela
 * da captura parada (`PerguntaDeCreditos.tsx`) pergunta UMA vez: "Quando a nuvem do mês acabar, usar seus créditos?". A resposta é
 * gravada no servidor (`PUT /api/me/permissao-de-creditos`) e muda quando a pessoa quiser. Não é oferta: não tem preço nem compra.
 */
type Ouvinte = () => void;

let pendente = false;
const ouvintes = new Set<Ouvinte>();

const avisar = () => {
  for (const o of [...ouvintes]) {
    try {
      o();
    } catch {
      /* um ouvinte quebrado não impede os outros nem a legenda */
    }
  }
};

/** O 402 de cota trouxe a pergunta? Marca como pendente (a tela decide quando mostrar). `true` se marcou agora. */
export function registrarPerguntaDeCreditos(status: number, corpo: unknown): boolean {
  if (status !== 402 || pendente) return false;
  const d = (corpo as { detalhes?: { perguntarPermissaoDeCreditos?: unknown } } | null)?.detalhes;
  if (d?.perguntarPermissaoDeCreditos !== true) return false;
  pendente = true;
  avisar();
  return true;
}

export const perguntaDeCreditosPendente = (): boolean => pendente;

/** A pessoa respondeu (ou dispensou nesta sessão): a pergunta sai da tela. */
export function encerrarPerguntaDeCreditos(): void {
  if (!pendente) return;
  pendente = false;
  avisar();
}

export function aoMudarAPerguntaDeCreditos(o: Ouvinte): () => void {
  ouvintes.add(o);
  return () => {
    ouvintes.delete(o);
  };
}

/** Só para os testes. */
export function _esquecerPerguntaDeCreditos(): void {
  pendente = false;
  ouvintes.clear();
}
