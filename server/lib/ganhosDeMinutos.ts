/**
 * OS GANHOS DE AO VIVO POR ESTUDO NO SERVIDOR (openspec `economia-de-uso`, tarefas 2.5 e 2.7). Atrás das flags `minutos_ao_vivo`
 * (o saldo) e `ganhos_por_estudo` (o crédito): desligadas, as rotas respondem 404 e nada é lido nem gravado.
 *
 *   GET  /api/me/minutos-ao-vivo[?fuso=]   o saldo de ganhos do dia (no fuso GRAVADO) e o que falta para o próximo ganho;
 *   POST /api/me/ganhos-de-minutos         confere o dia nas linhas gravadas e credita o que falta, idempotente.
 *
 * O CLIENTE NÃO DIZ O QUE GANHOU. O POST não leva ganho nenhum: o servidor apura o dia inteiro (`ganhosMerecidos`) das revisões,
 * rodadas e palavras que ele mesmo gravou, aplica o teto de 60 min e lança só o que ainda não estava no razão. Reenviar não
 * credita de novo (a chave é o `ganhoId`). Nada aqui lê duração, tempo de tela ou presença: só resultado (art. 9º, Decreto 12.880).
 *
 * PERFIL PROTEGIDO (menor, idade não declarada): nenhum minuto. O mesmo resultado rende Seeds, pela tabela que já existe: a meta
 * do dia credita `meta:<dia>` (o mesmo id da rota de crédito, então nunca em dobro). Aqui o perfil protegido recebe o saldo 0 e
 * nenhum convite a nada.
 *
 * Plano pago (e o self-host, que é o dono da própria máquina) não tem teto de Ao vivo no aparelho: o saldo responde `semTeto` e
 * nada é creditado (não há o que somar).
 */
import type { Request } from 'express'

import { ESPACO_DOS_MINUTOS, minutosGanhosNoDia } from '../../src/core/anuncios/premiado'
import {
  aplicarTetoDoDia,
  type GanhoApurado,
  ganhosMerecidos,
  type ProgressoDoDia,
  type ProximoGanho,
  proximoGanho,
} from '../../src/core/economia/ganhosPorEstudo'
import { valorDoCredito } from '../../src/core/economiaAutoridade'
import { ehRecusa } from '../../src/core/economiaAutoridade'
import { diaNoFuso } from '../../src/core/learning/economia'
import {
  ehPlanoPago,
  FLAG_GANHOS_POR_ESTUDO,
  FLAG_LEITURA_ATIVA,
  FLAG_MINUTOS_AO_VIVO,
  FLAG_PREMIADO_MINUTOS,
} from '../../src/core/planos'
import { anunciosPremiadosRepo } from '../db/repositories/anunciosPremiados'
import { economiaRepo } from '../db/repositories/economia'
import { exerciseResultsRepo } from '../db/repositories/exerciseResults'
import { ganhosDeMinutosRepo } from '../db/repositories/ganhosDeMinutos'
import { dadosDasMissoes } from '../db/repositories/metrics'
import { getPlanForUser } from './entitlements'
import { flagLigada } from './flags'
import { fusoDoUsuario } from './fusoDoUsuario'
import { estadoDeProtecao } from './idade'

const DIA_MS = 86_400_000

export interface SaldoDeMinutos {
  dia: string
  fuso: string
  /** Minutos ganhos HOJE (o que o cliente soma ao teto de 180 min). Sempre 0 no perfil protegido e no plano pago. */
  ganhosMin: number
  /** Minutos ganhos HOJE (no fuso gravado) com o premiado `minutos-20`; 0 sem a flag `premiado_minutos`, no protegido e no plano pago. */
  premiadoMin: number
  semTeto: boolean
  protegido: boolean
  /** A flag `ganhos_por_estudo`: o cliente só mostra "ganhar estudando" se ela estiver ligada. */
  ganhosAtivos: boolean
  proximo: ProximoGanho
}

export interface ResultadoDaConferencia extends SaldoDeMinutos {
  creditados: GanhoApurado[]
  /** Seeds creditadas agora (só o perfil protegido). */
  seedsCreditadas: number
}

export type Resposta<T> = { estado: 'desligada' } | { estado: 'ok'; valor: T }

/** As rodadas que as missões leem (jogos e, com a flag, a Leitura ativa): as mesmas da rota `/api/metrics/missoes`. */
async function rodadasDoDia(req: Request) {
  const [jogos, incluirLeitura] = await Promise.all([
    exerciseResultsRepo.linhasDeMaestria(req.userId),
    flagLigada(req, FLAG_LEITURA_ATIVA),
  ])
  if (!incluirLeitura) return { rodadas: jogos, incluirLeitura }
  return { rodadas: [...jogos, ...(await exerciseResultsRepo.linhasDeLeituraAtiva(req.userId))], incluirLeitura }
}

async function apurar(req: Request, fuso: string, dia: string, agora: number) {
  const [dados, { rodadas, incluirLeitura }, carimbosCertos] = await Promise.all([
    dadosDasMissoes(req.userId, fuso),
    rodadasDoDia(req),
    ganhosDeMinutosRepo.carimbosDeRevisoesCertas(req.userId, agora - 3 * DIA_MS),
  ])
  return ganhosMerecidos({
    dia,
    fuso,
    incluirLeitura,
    fontes: { revisoes: dados.revisoes, palavrasSalvas: dados.palavrasSalvas, rodadas },
    revisoesCertasNoDia: carimbosCertos.filter((t) => diaNoFuso(t, fuso) === dia).length,
  })
}

async function contexto(req: Request, fusoPedido: string | undefined, agora: number) {
  const [fuso, plano, protecao, ganhosAtivos] = await Promise.all([
    fusoDoUsuario(req.userId, fusoPedido),
    getPlanForUser(req.userId),
    estadoDeProtecao(req.userId, agora),
    flagLigada(req, FLAG_GANHOS_POR_ESTUDO),
  ])
  return {
    fuso,
    dia: diaNoFuso(agora, fuso),
    semTeto: ehPlanoPago(plano) || plano === 'selfhost',
    protegido: protecao.protegido,
    ganhosAtivos,
  }
}

/**
 * Os minutos do premiado `minutos-20` concluídos no DIA do fuso gravado (o balde é o da conta, não o UTC das tabelas de teto).
 * Olha 2 dias para trás (cobre qualquer fuso) e filtra no dia. Sem a flag, 0.
 */
export async function minutosDoPremiadoNoDia(req: Request, fuso: string, dia: string, agora: number): Promise<number> {
  if (!(await flagLigada(req, FLAG_PREMIADO_MINUTOS))) return 0
  const carimbos = await anunciosPremiadosRepo.carimbosConcluidos(req.userId, ESPACO_DOS_MINUTOS, agora - 2 * DIA_MS)
  return minutosGanhosNoDia(carimbos.filter((t) => diaNoFuso(t, fuso) === dia).length)
}

/** O saldo de ganhos do dia. `desligada` (flag `minutos_ao_vivo` desligada) vira 404 na rota. */
export async function saldoDeMinutos(
  req: Request,
  fusoPedido?: string,
  agora = Date.now(),
): Promise<Resposta<SaldoDeMinutos>> {
  if (!(await flagLigada(req, FLAG_MINUTOS_AO_VIVO))) return { estado: 'desligada' }
  const c = await contexto(req, fusoPedido, agora)
  const base = { dia: c.dia, fuso: c.fuso, semTeto: c.semTeto, protegido: c.protegido, ganhosAtivos: c.ganhosAtivos }
  if (c.semTeto || c.protegido) return { estado: 'ok', valor: { ...base, ganhosMin: 0, premiadoMin: 0, proximo: null } }
  const premiadoMin = await minutosDoPremiadoNoDia(req, c.fuso, c.dia, agora)
  if (!c.ganhosAtivos) return { estado: 'ok', valor: { ...base, ganhosMin: 0, premiadoMin, proximo: null } }
  const [doDia, { progresso }] = await Promise.all([
    ganhosDeMinutosRepo.doDia(req.userId, c.dia),
    apurar(req, c.fuso, c.dia, agora),
  ])
  const ganhosMin = doDia.reduce((s, g) => s + g.minutos, 0)
  return { estado: 'ok', valor: { ...base, ganhosMin, premiadoMin, proximo: proximoGanho(progresso, ganhosMin) } }
}

/** Confere o dia e credita o que falta. `desligada` (flag `ganhos_por_estudo` desligada) vira 404 na rota. */
export async function conferirGanhos(
  req: Request,
  fusoPedido?: string,
  agora = Date.now(),
): Promise<Resposta<ResultadoDaConferencia>> {
  if (!(await flagLigada(req, FLAG_GANHOS_POR_ESTUDO))) return { estado: 'desligada' }
  const c = await contexto(req, fusoPedido, agora)
  const base = { dia: c.dia, fuso: c.fuso, semTeto: c.semTeto, protegido: c.protegido, ganhosAtivos: true }
  const vazio = { creditados: [], seedsCreditadas: 0, ganhosMin: 0, premiadoMin: 0, proximo: null }
  if (c.semTeto) return { estado: 'ok', valor: { ...base, ...vazio } }

  const { ganhos, progresso } = await apurar(req, c.fuso, c.dia, agora)

  if (c.protegido) {
    /* O mesmo resultado rende SEEDS, nunca minutos de Ao vivo (D6). A meta usa o id e o valor da rota de crédito: nunca em dobro. */
    let seeds = 0
    if (ganhos.some((g) => g.tipo === 'meta')) {
      const credito = valorDoCredito(`meta:${c.dia}`)
      if (!ehRecusa(credito)) {
        const r = await economiaRepo.creditar(req.userId, {
          creditoId: credito.creditoId,
          amount: credito.seeds,
          xp: credito.xp,
          reason: credito.reason,
        })
        if (!r.jaExistia) seeds = credito.seeds
      }
    }
    return { estado: 'ok', valor: { ...base, ...vazio, seedsCreditadas: seeds } }
  }

  const jaCreditados = await ganhosDeMinutosRepo.doDia(req.userId, c.dia)
  const { aCreditar } = aplicarTetoDoDia(ganhos, jaCreditados)
  const creditados: GanhoApurado[] = []
  for (const g of aCreditar)
    if (
      await ganhosDeMinutosRepo.creditar(
        req.userId,
        { ganhoId: g.ganhoId, dia: c.dia, tipo: g.tipo, minutos: g.minutos },
        agora,
      )
    )
      creditados.push(g)
  const ganhosMin = jaCreditados.reduce((s, g) => s + g.minutos, 0) + creditados.reduce((s, g) => s + g.minutos, 0)
  return {
    estado: 'ok',
    valor: {
      ...base,
      ganhosMin,
      premiadoMin: await minutosDoPremiadoNoDia(req, c.fuso, c.dia, agora),
      proximo: proximoGanho(progresso as ProgressoDoDia, ganhosMin),
      creditados,
      seedsCreditadas: 0,
    },
  }
}
