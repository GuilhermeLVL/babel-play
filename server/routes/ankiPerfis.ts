/**
 * OS PERFIS DE MAPEAMENTO NA CONTA (openspec `motor-anki-mapeador` 3.3), montados sob `/api/anki` pelo `ankiRouter` (conta
 * obrigatória e conta liberada), atrás da flag `anki_mapeador` (desligada: 404, como se a rota não existisse).
 *
 *  - GET    /perfis        → `{ perfis: [{ estruturaHash, papeis, atualizadoEm }] }` (só os da conta)
 *  - PUT    /perfis/:hash  → `{ papeis }` (upsert; teto de 50 por conta, o mais antigo cai)
 *  - DELETE /perfis/:hash  → 204 (idempotente)
 *
 * Só hash e papéis: nenhum conteúdo de nota. Posse por `user_id` no repositório.
 */
import { type Request, type Response, Router } from 'express'

import { FLAG_ANKI_MAPEADOR } from '../../src/core/planos'
import { ankiPerfisRepo } from '../db/repositories/ankiPerfis'
import { erroDeRota } from '../lib/erroDeRota'
import { flagLigada } from '../lib/flags'
import { responderErro } from '../lib/respostaDeErro'
import { ankiPerfilHashParamSchema, ankiPerfilSchema, parseOr400 } from '../validation'

export const ankiPerfisRouter = Router({ caseSensitive: true })

ankiPerfisRouter.use('/perfis', async (req, res, next) => {
  try {
    if (!(await flagLigada(req, FLAG_ANKI_MAPEADOR))) return res.status(404).json({ error: 'não encontrado' })
    next()
  } catch (err) {
    falha(req, res, err)
  }
})

function falha(req: Request, res: Response, err: unknown): void {
  responderErro(
    res,
    500,
    erroDeRota(err, { event: 'anki_perfis_error', route: req.path, requestId: req.requestId }),
    'erro_interno',
  )
}

ankiPerfisRouter.get('/perfis', async (req, res) => {
  try {
    res.set('Cache-Control', 'private, no-store')
    res.json({ perfis: await ankiPerfisRepo.listar(req.userId) })
  } catch (err) {
    falha(req, res, err)
  }
})

ankiPerfisRouter.put('/perfis/:hash', async (req, res) => {
  const p = parseOr400(ankiPerfilHashParamSchema, req.params, res)
  if (!p) return
  const corpo = parseOr400(ankiPerfilSchema, req.body, res)
  if (!corpo) return
  try {
    await ankiPerfisRepo.gravar(req.userId, p.hash, corpo.papeis)
    res.json({ perfis: await ankiPerfisRepo.listar(req.userId) })
  } catch (err) {
    falha(req, res, err)
  }
})

ankiPerfisRouter.delete('/perfis/:hash', async (req, res) => {
  const p = parseOr400(ankiPerfilHashParamSchema, req.params, res)
  if (!p) return
  try {
    await ankiPerfisRepo.apagar(req.userId, p.hash)
    res.status(204).end()
  } catch (err) {
    falha(req, res, err)
  }
})
