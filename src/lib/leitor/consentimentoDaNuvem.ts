/**
 * O CONSENTIMENTO POR LIVRO PARA A VOZ NATURAL DA NUVEM (audiolivros F4, flag `audiolivros_nuvem`): quais livros DA PESSOA
 * ela deixou o servidor de voz ler, e quando. É dado da CONTA e fica só neste aparelho: passa pelo armazém por conta
 * (some ao sair ou trocar de conta; nunca vai para outra conta do mesmo aparelho). A decisão em si é de
 * `core/leitura/nuvemDoLivro.ts`. Sem `localStorage`, ninguém consentiu (nada vai à nuvem).
 */
import { criarChaveLocalPorConta } from '../armazemLocalPorConta';

const chave = criarChaveLocalPorConta<unknown>('frasy.audiolivros.nuvem-consentida', {
  nome: 'audiolivros-nuvem-consentida',
});

/** Disparado em `window` quando o consentimento de algum livro muda (o leitor refaz a decisão e o painel). */
export const EVENTO_DO_CONSENTIMENTO_DA_NUVEM = 'frasy:consentimento-da-nuvem-do-livro';

function ler(): Record<string, number> {
  const v = chave.ler();
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const saida: Record<string, number> = {};
  for (const [id, quando] of Object.entries(v as Record<string, unknown>))
    if (typeof quando === 'number' && Number.isFinite(quando)) saida[id] = quando;
  return saida;
}

const avisar = () => {
  try {
    window.dispatchEvent(new Event(EVENTO_DO_CONSENTIMENTO_DA_NUVEM));
  } catch {
    /* sem window (teste em node): ninguém para avisar */
  }
};

export const consentiuNuvemNoLivro = (livroId: string): boolean => Object.hasOwn(ler(), livroId);

/** Registra o "Usar voz natural" deste livro. `false` se não deu para guardar (então NÃO vale: nada vai à nuvem). */
export function consentirNuvemNoLivro(livroId: string, agora = Date.now()): boolean {
  if (!livroId) return false;
  const ok = chave.gravar({ ...ler(), [livroId]: agora });
  if (ok) avisar();
  return ok;
}

/** "Manter no aparelho" depois de ter liberado: o livro volta a ser lido só aqui. */
export function revogarNuvemNoLivro(livroId: string): void {
  const atual = ler();
  if (!Object.hasOwn(atual, livroId)) return;
  delete atual[livroId];
  if (Object.keys(atual).length) chave.gravar(atual);
  else chave.apagar();
  avisar();
}
