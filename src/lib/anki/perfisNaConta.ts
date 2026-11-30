/**
 * OS PERFIS DE MAPEAMENTO SEGUINDO A PESSOA ENTRE APARELHOS (openspec `motor-anki-mapeador` 3.3; flag `anki_mapeador`).
 * O aparelho continua sendo a primeira fonte (`perfisDeMapeamento.ts`); com conta, o que a pessoa confirmou também vai para a
 * conta (só hash e papéis), e o que a conta tem e o aparelho não tem entra no aparelho. TUDO aqui é "melhor esforço": sem conta,
 * sem rede ou com a rota desligada (404), nada muda e nenhum erro sobe — o palpite automático e o perfil local seguem valendo.
 */
import type { PapelNaImportacao } from '../../core/anki';
import { apagarPerfilDaConta, gravarPerfilNaConta, listarPerfisDaConta } from '../../data/apiAnki';
import { donoDaIdentidade } from '../identidade';
import { esquecerPerfil, lerPerfis, salvarPerfil } from './perfisDeMapeamento';

/** Há conta (e não visitante nem self-host)? Só então o perfil vai ao servidor. */
export function temContaParaPerfis(): boolean {
  const dono = donoDaIdentidade();
  return !!dono && dono !== 'anonimo' && dono !== 'selfhost';
}

/** Traz para o aparelho os perfis da conta que ele ainda não tem. Devolve quantos entraram. */
export async function trazerPerfisDaConta(): Promise<number> {
  if (!temContaParaPerfis()) return 0;
  try {
    const locais = lerPerfis();
    let novos = 0;
    for (const p of await listarPerfisDaConta()) {
      if (locais[p.estruturaHash]) continue;
      salvarPerfil(p.estruturaHash, p.papeis, p.atualizadoEm);
      novos += 1;
    }
    return novos;
  } catch {
    return 0;
  }
}

/** Manda para a conta o que a pessoa acabou de confirmar. */
export async function enviarPerfisParaConta(escolhas: Record<string, PapelNaImportacao[]>): Promise<void> {
  if (!temContaParaPerfis()) return;
  try {
    for (const [hash, papeis] of Object.entries(escolhas)) await gravarPerfilNaConta(hash, papeis);
  } catch {
    /* melhor esforço: o aparelho já guardou */
  }
}

/** Esquecer vale nos dois lugares: no aparelho na hora, e na conta se houver. */
export function esquecerPerfilEmTodoLugar(hash: string): void {
  esquecerPerfil(hash);
  if (!temContaParaPerfis()) return;
  void apagarPerfilDaConta(hash).catch(() => undefined);
}
