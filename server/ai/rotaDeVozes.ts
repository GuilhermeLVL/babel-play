/**
 * `GET /api/ai/vozes?idioma=pt` — o catálogo de vozes prontas do idioma (openspec `interprete-vozes-por-falante`, 1.2).
 *
 * Atrás da flag `interprete_voz_por_falante` (404 `recurso_indisponivel`). Quem não tem a voz natural da nuvem (Grátis,
 * convidado, teste) recebe 200 com `nuvem: false` e a lista vazia: a escolha de voz do aparelho não passa por aqui.
 * Só leitura de metadado do servidor, sem provedor, sem custo, sem dado da pessoa; a resposta é a mesma para todos
 * com o mesmo direito, mas segue `private` por vir de uma sessão. Sem clonagem: só vozes prontas.
 */
import type { Request, Response } from 'express'
import { z } from 'zod'

import { FLAG_INTERPRETE_VOZ_POR_FALANTE } from '../../src/core/planos'
import { vozDaNuvemLiberada } from '../../src/core/vozNatural'
import { getEntitlements, resolverPlano } from '../lib/entitlements'
import { erroDeRota } from '../lib/erroDeRota'
import { flagLigada } from '../lib/flags'
import { envelopeDeErro } from '../lib/respostaDeErro'
import { catalogoDeVozes } from './catalogoDeVozes'
import { pernasDeVoz, pernasDoNivelDeVoz } from './provedoresDeVoz'

const esquemaDaConsulta = z.strictObject({
  idioma: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/),
})

export async function listarVozes(req: Request, res: Response): Promise<void> {
  if (!(await flagLigada(req, FLAG_INTERPRETE_VOZ_POR_FALANTE))) {
    res.status(404).json(envelopeDeErro('recurso indisponível', 'recurso_indisponivel'))
    return
  }
  const consulta = esquemaDaConsulta.safeParse(req.query)
  if (!consulta.success) {
    res.status(400).json(envelopeDeErro('idioma inválido', 'idioma_invalido'))
    return
  }
  let plano
  let emTeste: boolean
  try {
    const resolvido = await resolverPlano(req.userId)
    plano = getEntitlements(resolvido.plano, resolvido.matriz)
    emTeste = resolvido.teste !== null
  } catch (err) {
    res.status(502).json({ error: `falha ao checar o plano: ${erroDeRota(err, { event: 'vozes_erro' })}` })
    return
  }
  const idioma = consulta.data.idioma.split('-')[0].toLowerCase()
  const liberada = vozDaNuvemLiberada({ plan: plano.plan, vozNatural: plano.vozNatural === true, emTeste })
  const pernas = liberada ? pernasDoNivelDeVoz(pernasDeVoz(), plano.nivelDeVoz) : []
  const catalogo = catalogoDeVozes(pernas, idioma)
  res.setHeader('Cache-Control', 'private, max-age=300')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.json({ ...catalogo, nuvem: liberada })
}
