/**
 * O TETO DIÁRIO DE NUVEM DO MENOR DA FAMÍLIA (openspec `economia-de-uso`, D6/2.10). Folha: só o repositório e o core, para
 * a cota (`usageQuota.ts`) poder lê-lo sem ciclo.
 *
 * Quem não está num grupo não tem teto aqui (`Infinity`: vale o do plano, como sempre). Quem está, tem o que o
 * responsável definiu (padrão 30 min, de 0 a 120), em SEGUNDOS, e a reserva de STT do dia o aplica por cima do uso justo do
 * plano (o menor dos dois). As linhas só nascem com a flag `venda_familia` ligada (`server/routes/responsavel.ts`), então
 * com a flag nunca ligada esta leitura devolve `Infinity` e nada muda. Leitura que falha LANÇA (falha fechada, como as cotas).
 */
import { tetoDeNuvemEmSegundos } from '../../src/core/familia/familia'
import { familiaRepo } from '../db/repositories/familia'
import type { UserId } from './authContext'

/** O teto de STT do dia do menor, em segundos; `Infinity` se ele não está em nenhum grupo. */
export async function tetoDoDiaDoMenorEmSegundos(userId: UserId): Promise<number> {
  const linha = await familiaRepo.doMembro(userId)
  return linha ? tetoDeNuvemEmSegundos(Number(linha.tetoNuvemMin)) : Number.POSITIVE_INFINITY
}
