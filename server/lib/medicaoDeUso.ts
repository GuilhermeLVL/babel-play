/**
 * A MEDIÇÃO DE USO DA FASE 0 NO SERVIDOR (openspec `economia-de-uso`, tarefa 1.1). Tudo atrás da flag `medicao_de_uso`, que
 * nasce DESLIGADA (PG 0054): desligada, a rota do relato responde 404 e nada é lido, contado ou gravado.
 *
 * O RELATO (`POST /api/me/medicao-do-dia`, conta logada). O corpo é o `RelatoDoDia` do core (só números e a data; campo a mais é
 * 400). O servidor acrescenta o que só ele sabe, sem guardar nada da pessoa:
 *   - o SEGMENTO: perfil protegido (menor ou idade não declarada, `estadoDeProtecao`) entra SÓ na contagem total do dia;
 *   - a FAIXA DA FRANQUIA do mês: a do plano (`sttSegundosMes`) ou, no Grátis, a do alívio (`FRANQUIA_DE_ALIVIO`).
 * Depois soma uma pessoa em cada célula (`medicao_de_uso_diaria`) e esquece. O "já relatou este dia" é uma janela do DIA em
 * `usage_counters` (`METRIC_MEDICAO_RELATO_DIA`), podada com as outras janelas diárias em 3 dias (`podarJanelasDiarias`): é a
 * única marca por conta, e some sozinha. Relato repetido responde 204 sem somar.
 *
 * A LEITURA (`GET /api/admin/medicao-de-uso[?bloco=N]`, admin/support) devolve `agregadoPublicavel` do core para UM bloco fixo
 * de 28 dias já fechado: sem janela livre, sem detalhe por dia, grupos com menos de 5 suprimidos e contagens arredondadas para
 * múltiplo de 5 (regra no `design.md` da change). É o que `scripts/economia/portao.mjs` lê.
 */
import type { Request } from 'express'

import {
  type AgregadoPublicavel,
  agregadoPublicavel,
  blocoFechado,
  celulasDoRelato,
  diasDoBloco,
  faixaDaFranquia,
  ultimoBlocoFechado,
  validarRelatoDoDia,
} from '../../src/core/economia/medicaoDeUso'
import { definicaoDoPlano, FLAG_MEDICAO_DE_USO, FRANQUIA_DE_ALIVIO } from '../../src/core/planos'
import { medicaoDeUsoRepo } from '../db/repositories/medicaoDeUso'
import { usageCountersRepo } from '../db/repositories/usageCounters'
import { contaDoPool, resolverPlano } from './entitlements'
import { flagLigada } from './flags'
import { estadoDeProtecao } from './idade'
import { currentWindow, METRIC_ALIVIO_STT_SEGUNDOS, METRIC_MEDICAO_RELATO_DIA, METRIC_STT_SEGUNDOS } from './usageQuota'

const diaUtc = (agora: number): string => new Date(agora).toISOString().slice(0, 10)

/** O resultado do relato, para a rota escolher o status. */
export type ResultadoDoRelato = 'desligada' | 'invalido' | 'somado' | 'repetido'

/**
 * A faixa da franquia do mês da conta: a do plano (`sttSegundosMes` > 0); sem teto (self-host), `sem_franquia`; sem nuvem no
 * plano (Grátis), a do alívio do aparelho fraco.
 */
async function faixaDaFranquiaDaConta(userId: NonNullable<Request['userId']>) {
  const r = await resolverPlano(userId)
  const teto = definicaoDoPlano(r.plano, r.matriz).quotas.sttSegundosMes
  const janela = currentWindow()
  if (teto === null) return faixaDaFranquia(0, null)
  if (teto > 0)
    return faixaDaFranquia(await usageCountersRepo.get(await contaDoPool(userId), METRIC_STT_SEGUNDOS, janela), teto)
  return faixaDaFranquia(
    await usageCountersRepo.get(userId, METRIC_ALIVIO_STT_SEGUNDOS, janela),
    FRANQUIA_DE_ALIVIO.sttSegundosMes,
  )
}

/** Soma o relato do dia da conta do `req`. Nada roda com a flag desligada. */
export async function registrarRelatoDoDia(
  req: Request,
  corpo: unknown,
  agora = Date.now(),
): Promise<ResultadoDoRelato> {
  if (!(await flagLigada(req, FLAG_MEDICAO_DE_USO))) return 'desligada'
  const relato = validarRelatoDoDia(corpo, diaUtc(agora))
  if (!relato) return 'invalido'
  const userId = req.userId
  /* Tudo o que pode falhar na LEITURA vem antes da marca: depois dela só sobra uma instrução de escrita. */
  const protegido = (await estadoDeProtecao(userId, agora)).protegido
  const franquia = protegido ? 'sem_franquia' : await faixaDaFranquiaDaConta(userId)
  const celulas = celulasDoRelato(relato, { segmento: protegido ? 'protegido' : 'adulto', franquia })
  /* Uma vez por dia relatado: a reserva com teto 1 é atômica, então dois envios simultâneos somam uma vez só. */
  if (!(await usageCountersRepo.reserve(userId, METRIC_MEDICAO_RELATO_DIA, relato.dia, 1))) return 'repetido'
  try {
    await medicaoDeUsoRepo.somarPessoa(relato.dia, celulas)
  } catch (err) {
    /* A soma não entrou: devolve a marca, para o próximo envio contar inteiro (e não "repetido" com o dia pela metade). */
    await usageCountersRepo.refund(userId, METRIC_MEDICAO_RELATO_DIA, relato.dia, 1).catch(() => {})
    throw err
  }
  return 'somado'
}

/**
 * A leitura publicável de UM bloco fixo de 28 dias (`blocoFechado`): o último fechado, se `bloco` não vier. `null` = o bloco não
 * existe ou ainda não fechou (o bloco corrente nunca é publicado: lê-lo dia a dia seria diferença entre leituras).
 */
export async function lerAgregadoDaMedicao(
  bloco: number | null,
  agora = Date.now(),
): Promise<AgregadoPublicavel | null> {
  const hoje = diaUtc(agora)
  const indice = bloco ?? ultimoBlocoFechado(hoje)
  if (indice === null || !blocoFechado(indice, hoje)) return null
  const { de, ate } = diasDoBloco(indice)
  const [linhas, gasto] = await Promise.all([medicaoDeUsoRepo.celulas(de, ate), medicaoDeUsoRepo.gastos(de, ate)])
  return agregadoPublicavel({ bloco: indice, linhas, gasto })
}
