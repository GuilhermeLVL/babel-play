/**
 * AO VIVO NO APARELHO, GANHOS E PERMISSÃO DE CRÉDITOS (montada em `/api/me`; openspec `economia-de-uso`, 2.5, 2.7 e 2.8).
 *
 *   GET  /api/me/minutos-ao-vivo[?fuso=]   saldo de ganhos do dia (flag `minutos_ao_vivo`; desligada = 404)
 *   POST /api/me/ganhos-de-minutos         confere o dia e credita o que falta (flag `ganhos_por_estudo`; desligada = 404)
 *   GET  /api/me/permissao-de-creditos     a resposta gravada (flag `creditos_de_uso`; desligada = 404)
 *   PUT  /api/me/permissao-de-creditos     { permite: boolean }; só adulto (perfil protegido = 403)
 *
 * Regras e porquê: `server/lib/ganhosDeMinutos.ts` e `src/core/economia/ordemDeConsumo.ts`.
 */
import { Router } from 'express'
import { z } from 'zod'

import { FLAG_CREDITOS_DE_USO } from '../../src/core/planos'
import { estadoDaContaRepo } from '../db/repositories/estadoDaConta'
import { erroDeRota } from '../lib/erroDeRota'
import { flagLigada } from '../lib/flags'
import { conferirGanhos, saldoDeMinutos } from '../lib/ganhosDeMinutos'
import { estadoDeProtecao } from '../lib/idade'
import { responderErro } from '../lib/respostaDeErro'
import { parseOr400 } from '../validation'

export const minutosAoVivoRouter = Router({ caseSensitive: true })

const desligada = (res: Parameters<typeof responderErro>[0]) =>
  responderErro(res, 404, 'recurso indisponível', 'recurso_indisponivel')

const fusoDaConsulta = (v: unknown): string | undefined => (typeof v === 'string' && v.length <= 64 ? v : undefined)

const ganhosSchema = z.object({ fuso: z.string().max(64).optional() }).strict()
const permissaoSchema = z.object({ permite: z.boolean() }).strict()

minutosAoVivoRouter.get('/minutos-ao-vivo', async (req, res) => {
  try {
    const r = await saldoDeMinutos(req, fusoDaConsulta(req.query.fuso))
    if (r.estado === 'desligada') return desligada(res)
    res.json(r.valor)
  } catch (err) {
    res
      .status(500)
      .json({ error: erroDeRota(err, { status: 500, event: 'me_minutos_error', requestId: req.requestId }) })
  }
})

minutosAoVivoRouter.post('/ganhos-de-minutos', async (req, res) => {
  const corpo = parseOr400(ganhosSchema, req.body ?? {}, res)
  if (!corpo) return
  try {
    const r = await conferirGanhos(req, corpo.fuso)
    if (r.estado === 'desligada') return desligada(res)
    res.json(r.valor)
  } catch (err) {
    res
      .status(500)
      .json({ error: erroDeRota(err, { status: 500, event: 'me_ganhos_error', requestId: req.requestId }) })
  }
})

minutosAoVivoRouter.get('/permissao-de-creditos', async (req, res) => {
  try {
    if (!(await flagLigada(req, FLAG_CREDITOS_DE_USO))) return desligada(res)
    const { protegido } = await estadoDeProtecao(req.userId)
    /* O perfil protegido não vê crédito: nem a pergunta existe para ele. */
    if (protegido) return responderErro(res, 403, 'indisponível para este perfil', 'perfil_protegido')
    res.json({ permite: await estadoDaContaRepo.permissaoDeCreditos(req.userId) })
  } catch (err) {
    res
      .status(500)
      .json({ error: erroDeRota(err, { status: 500, event: 'me_permissao_error', requestId: req.requestId }) })
  }
})

minutosAoVivoRouter.put('/permissao-de-creditos', async (req, res) => {
  const corpo = parseOr400(permissaoSchema, req.body, res)
  if (!corpo) return
  try {
    if (!(await flagLigada(req, FLAG_CREDITOS_DE_USO))) return desligada(res)
    const { protegido } = await estadoDeProtecao(req.userId)
    if (protegido) return responderErro(res, 403, 'indisponível para este perfil', 'perfil_protegido')
    await estadoDaContaRepo.gravarPermissaoDeCreditos(req.userId, corpo.permite, Date.now())
    res.json({ permite: corpo.permite })
  } catch (err) {
    res
      .status(500)
      .json({ error: erroDeRota(err, { status: 500, event: 'me_permissao_error', requestId: req.requestId }) })
  }
})
