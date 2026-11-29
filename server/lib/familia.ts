/**
 * A FAMÍLIA NO SERVIDOR (openspec `economia-de-uso`, D6/2.10): a política que as rotas de `responsavel.ts` aplicam.
 *
 * AS PORTAS de quem gere o grupo, nesta ordem (`podeGerirFamilia`):
 *   1. FLAG `venda_familia` desligada → 404 `familia_indisponivel` (a rota "não existe": nada muda para quem não a vê);
 *   2. ADULTO declarado (18+), nunca o perfil protegido → 403 `so_responsavel_adulto`;
 *   3. PLANO Família em vigor na conta do responsável (o plano EFETIVO resolvido no servidor, nunca o que o cliente diz)
 *      → 403 `sem_plano_familia`.
 * Depois delas, cada menor só entra se o VÍNCULO com o responsável foi ACEITO e é o ATUAL (`responsavelVigente`: ECA Digital
 * art. 24, e o consentimento específico de menor de 12) e se há vaga (5 pessoas contando o responsável).
 *
 * O RESUMO SEMANAL é montado só com os números que o aparelho do menor relatou (`familia_atividade_dia`) e o nome que o
 * responsável já conhece: nenhuma transcrição, palavra, nome de vídeo nem texto livre (`ResumoDoMenor`).
 */
import type { Request, Response } from 'express'

import {
  type AtividadeDoDia,
  montarResumoDoMenor,
  nuvemDeHoje,
  type ResumoSemanal,
  semanaFechadaAte,
} from '../../src/core/familia/familia'
import { FLAG_VENDA_FAMILIA } from '../../src/core/planos'
import { familiaRepo, type MembroDaFamilia } from '../db/repositories/familia'
import { usageCountersRepo } from '../db/repositories/usageCounters'
import { usersRepo } from '../db/repositories/users'
import { asUserId, type UserId } from './authContext'
import { getPlanForUser } from './entitlements'
import { membroVigente } from './familiaTeto'
import { flagLigada } from './flags'
import { ehAdultoDeclarado } from './idade'
import { responderErro } from './respostaDeErro'
import { janelaDoDia, METRIC_STT_SEGUNDOS_DIA } from './usageQuota'

export const MENSAGENS_DA_FAMILIA = {
  indisponivel: 'a Família não está disponível agora',
  soAdulto: 'só um adulto (18 anos ou mais) gere a Família',
  semPlano: 'a Família precisa do plano Família ativo na sua conta',
  semVinculo: 'você não é o responsável por esta conta',
  grupoCheio: 'a Família já tem 5 pessoas, contando você',
  emOutroGrupo: 'esta conta já está na Família de outra pessoa',
  naoEstaNoGrupo: 'esta conta não está na sua Família',
} as const

/**
 * As três portas do responsável. Respondeu o erro, devolve `false`. Com `semPlano: true` a terceira porta (o plano Família em
 * vigor) NÃO barra, só informa em `planoVigente`: é para as ações que REDUZEM acesso (reduzir o teto do menor, tirá-lo do
 * grupo, ver quem está nele). Pagamento vencido nunca prende o responsável a um acesso que ele quer tirar; o que AUMENTA
 * acesso (subir o teto, incluir menor, resumo) segue exigindo o plano.
 */
export async function podeGerirFamilia(
  req: Request,
  res: Response,
  opcoes: { semPlano?: boolean } = {},
): Promise<false | { planoVigente: boolean }> {
  if (!(await flagLigada(req, FLAG_VENDA_FAMILIA))) {
    responderErro(res, 404, MENSAGENS_DA_FAMILIA.indisponivel, 'familia_indisponivel')
    return false
  }
  if (req.convidado || !(await ehAdultoDeclarado(req.userId)).adulto) {
    responderErro(res, 403, MENSAGENS_DA_FAMILIA.soAdulto, 'so_responsavel_adulto')
    return false
  }
  const planoVigente = (await getPlanForUser(req.userId)) === 'familia'
  if (!planoVigente && opcoes.semPlano !== true) {
    responderErro(res, 403, MENSAGENS_DA_FAMILIA.semPlano, 'sem_plano_familia')
    return false
  }
  return { planoVigente }
}

/** Os membros do grupo que AINDA são dele (menores, com o vínculo atual dele); quem não é mais sai do grupo aqui. */
async function membrosVigentes(responsavel: UserId): Promise<MembroDaFamilia[]> {
  const vigentes: MembroDaFamilia[] = []
  for (const m of await familiaRepo.membros(responsavel)) {
    const v = await membroVigente(m)
    if (v) vigentes.push(v)
  }
  return vigentes
}

/** Um menor do grupo como o responsável o vê: número e nome, nada mais. */
export interface MenorDoGrupo {
  menorId: string
  nome: string | null
  tetoNuvemMin: number
  nuvemHojeMin: number
  nuvemRestanteHojeMin: number
}

/** Os menores do grupo, com o que a nuvem de HOJE já gastou (o contador de STT do dia do próprio menor). */
export async function menoresDoGrupo(responsavel: UserId, membros?: MembroDaFamilia[]): Promise<MenorDoGrupo[]> {
  const linhas = membros ?? (await membrosVigentes(responsavel))
  const saida: MenorDoGrupo[] = []
  for (const m of linhas) {
    const menor = asUserId(m.membroUserId)
    const [usuario, usadoSeg] = await Promise.all([
      usersRepo.get(menor),
      janelaDoDia(menor).then((dia) => usageCountersRepo.get(menor, METRIC_STT_SEGUNDOS_DIA, dia)),
    ])
    const teto = Number(m.tetoNuvemMin)
    const hoje = nuvemDeHoje(teto, usadoSeg)
    saida.push({
      menorId: m.membroUserId,
      nome: usuario?.displayName ?? null,
      tetoNuvemMin: teto,
      nuvemHojeMin: hoje.usadoMin,
      nuvemRestanteHojeMin: hoje.restanteMin,
    })
  }
  return saida
}

/** O resumo da última semana fechada do grupo do responsável (segunda a domingo, no dia local dele). */
export async function resumoDaSemana(responsavel: UserId): Promise<ResumoSemanal> {
  const hoje = await janelaDoDia(responsavel)
  const semana = semanaFechadaAte(hoje)
  const membros = await membrosVigentes(responsavel)
  const ids = membros.map((m) => asUserId(m.membroUserId))
  const dias = await familiaRepo.atividade(ids, semana.de, semana.ate)
  const menores = await Promise.all(
    membros.map(async (m) => {
      const usuario = await usersRepo.get(asUserId(m.membroUserId))
      const doMenor: AtividadeDoDia[] = dias
        .filter((d) => d.userId === m.membroUserId)
        .map((d) => ({
          dia: d.dia,
          aoVivoMin: Number(d.aoVivoMin),
          revisoes: Number(d.revisoes),
          metas: Number(d.metas),
        }))
      return montarResumoDoMenor({ menorId: m.membroUserId, nome: usuario?.displayName ?? null }, doMenor, semana)
    }),
  )
  return { semana, menores }
}
