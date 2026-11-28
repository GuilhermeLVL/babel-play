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
 * A LEITURA (`GET /api/admin/medicao-de-uso`, admin/support) devolve `agregadoPublicavel` do core: grupos com menos de 5 pessoas
 * suprimidos, só números e datas. É o que `scripts/economia/portao.mjs` lê.
 */
import type { Request } from 'express'

import {
  type AgregadoPublicavel,
  agregadoPublicavel,
  celulasDoRelato,
  faixaDaFranquia,
  validarRelatoDoDia,
} from '../../src/core/economia/medicaoDeUso'
import { definicaoDoPlano, FLAG_MEDICAO_DE_USO, FRANQUIA_DE_ALIVIO } from '../../src/core/planos'
import { medicaoDeUsoRepo } from '../db/repositories/medicaoDeUso'
import { usageCountersRepo } from '../db/repositories/usageCounters'
import { getPlanForUser } from './entitlements'
import { flagLigada } from './flags'
import { estadoDeProtecao } from './idade'
import { currentWindow, METRIC_ALIVIO_STT_SEGUNDOS, METRIC_MEDICAO_RELATO_DIA, METRIC_STT_SEGUNDOS } from './usageQuota'

const DIA_MS = 86_400_000
const diaUtc = (agora: number): string => new Date(agora).toISOString().slice(0, 10)

/** O resultado do relato, para a rota escolher o status. */
export type ResultadoDoRelato = 'desligada' | 'invalido' | 'somado' | 'repetido'

/**
 * A faixa da franquia do mês da conta: a do plano (`sttSegundosMes` > 0); sem teto (self-host), `sem_franquia`; sem nuvem no
 * plano (Grátis), a do alívio do aparelho fraco.
 */
async function faixaDaFranquiaDaConta(userId: NonNullable<Request['userId']>) {
  const teto = definicaoDoPlano(await getPlanForUser(userId)).quotas.sttSegundosMes
  const janela = currentWindow()
  if (teto === null) return faixaDaFranquia(0, null)
  if (teto > 0) return faixaDaFranquia(await usageCountersRepo.get(userId, METRIC_STT_SEGUNDOS, janela), teto)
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
  /* Uma vez por dia relatado: a reserva com teto 1 é atômica, então dois envios simultâneos somam uma vez só. */
  if (!(await usageCountersRepo.reserve(userId, METRIC_MEDICAO_RELATO_DIA, relato.dia, 1))) return 'repetido'
  const protegido = (await estadoDeProtecao(userId, agora)).protegido
  const franquia = protegido ? 'sem_franquia' : await faixaDaFranquiaDaConta(userId)
  await medicaoDeUsoRepo.somarPessoa(
    relato.dia,
    celulasDoRelato(relato, { segmento: protegido ? 'protegido' : 'adulto', franquia }),
    agora,
  )
  return 'somado'
}

/** Quantos dias a leitura cobre, no máximo (o portão pede 4 semanas). */
export const MAX_DIAS_DA_LEITURA = 92

/** A leitura agregada dos últimos `dias` dias UTC (inclusive hoje), já suprimida. */
export async function lerAgregadoDaMedicao(dias: number, agora = Date.now()): Promise<AgregadoPublicavel> {
  const n = Math.min(MAX_DIAS_DA_LEITURA, Math.max(1, Math.floor(dias)))
  const ate = diaUtc(agora + DIA_MS) // o fuso de +14 h já está no dia seguinte
  const de = diaUtc(agora - (n - 1) * DIA_MS)
  const [linhas, gasto] = await Promise.all([medicaoDeUsoRepo.celulas(de, ate), medicaoDeUsoRepo.gastos(de, ate)])
  return agregadoPublicavel({ de, ate, linhas, gasto })
}
