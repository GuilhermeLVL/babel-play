/**
 * OS EFEITOS NA AGENDA DE HOJE, NESTE APARELHO (openspec `modelo-do-aluno-e-dados` 3.4, flag `jogos_do_aluno_v2`): quais cartões
 * já receberam nota de um jogo hoje, para dar um efeito por palavra por dia. É dado DA CONTA: passa pelo armazém por conta
 * (some ao sair ou trocar de conta). `localStorage` indisponível = sem limite local, sem erro.
 */
import { type EfeitosDoDia, lerEfeitos, registrarEfeito } from '../../core/minigames/agendaDoJogo';
import { criarChaveLocalPorConta } from '../armazemLocalPorConta';

const chave = criarChaveLocalPorConta<unknown>('babel.jogos.efeitos-do-dia', { nome: 'jogos-efeitos-do-dia' });

/** O dia LOCAL do aparelho, `AAAA-MM-DD` (a régua do balde do dia no cliente). */
export function diaDeHoje(agora = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`;
}

export function lerEfeitosDeHoje(): EfeitosDoDia | null {
  return lerEfeitos(chave.ler());
}

export function gravarEfeitosDeHoje(cardIds: readonly string[], dia = diaDeHoje()): void {
  if (!cardIds.length) return;
  let e = lerEfeitos(chave.ler());
  for (const id of cardIds) e = registrarEfeito(e, dia, id);
  chave.gravar(e);
}
