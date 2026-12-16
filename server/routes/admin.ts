/**
 * Rotas ADMIN (montadas em `/api/admin`, atrás do authMiddleware). Superfície cross-tenant — cada
 * rota é gateada por `requireRole`. Leitura: admin E support. Escrita: só admin. Esta é a ÚNICA porta
 * de acesso a dado de OUTRO dono; os repositórios normais seguem escopados por `UserId` do request.
 */
import { Router } from 'express'
import { z } from 'zod'

import {
  normalizarPlano,
  type PlanoDeAssinatura,
  PLANOS_DE_ASSINATURA,
  type VersaoDaMatriz,
} from '../../src/core/planos'
import { billingEventsRepo } from '../db/repositories/billingEvents'
import { calibracaoDoUsuario } from '../db/repositories/calibracao'
import { resumoDoDono } from '../db/repositories/resumo'
import { concessaoDoOperador, subscriptionsRepo } from '../db/repositories/subscriptions'
import { usersRepo } from '../db/repositories/users'
import { asUserId } from '../lib/authContext'
import { aplicarEvento, eventoSchema } from '../lib/billingEventos'
import { lerUltimosErros } from '../lib/diarioDeErros'
import { definirFlag, ErroDeFlag, listarFlagsCruas } from '../lib/flags'
import { log } from '../lib/logger'
import { MatrizIndisponivel, versaoDaMatrizDaConta } from '../lib/matrizDePlanos'
import { lerAgregadoDaMedicao } from '../lib/medicaoDeUso'
import { estadoDoOrcamento } from '../lib/orcamentoDeIa'
import { pseudonimoDoUsuario } from '../lib/pseudonimoDeUsuario'
import { requireRole } from '../lib/rbac'
import { responderErro } from '../lib/respostaDeErro'
import { modoDeReconciliacao, reconciliarVencidos } from '../lib/storageQuota'
import { idParamSchema, parseOr400 } from '../validation'

export const adminRouter = Router({ caseSensitive: true })

// ── Leitura (admin + support) ────────────────────────────────────────────────

/**
 * O ORÇAMENTO DE IA DO MÊS (Fase 2 do lançamento): gasto estimado, teto, percentual, quando os
 * limiares de 80% e 100% foram cruzados e se o portão está aberto. É o painel do operador para a
 * decisão "subir o teto, desligar a nuvem (AI_ENABLED=0) ou esperar o mês virar".
 */
adminRouter.get('/ia', requireRole('admin', 'support'), async (_req, res) => {
  res.json(await estadoDoOrcamento())
})
/**
 * A MEDIÇÃO DE USO DA FASE 0 (openspec `economia-de-uso`, 1.1): o agregado de UM bloco fixo de 28 dias já fechado (`?bloco=N`;
 * sem ele, o último fechado). Não há janela de tamanho livre: qualquer outro parâmetro é 400 (uma janela livre deixaria subtrair
 * duas leituras e isolar um dia suprimido). Bloco aberto ou inexistente: 404. Só números e datas, grupos de menos de 5 suprimidos.
 */
adminRouter.get('/medicao-de-uso', requireRole('admin', 'support'), async (req, res) => {
  const extras = Object.keys(req.query).filter((k) => k !== 'bloco')
  const bruto = req.query.bloco
  const bloco = bruto === undefined ? null : typeof bruto === 'string' && /^\d{1,4}$/.test(bruto) ? Number(bruto) : NaN
  if (extras.length > 0 || Number.isNaN(bloco)) {
    responderErro(
      res,
      400,
      'só `bloco` (número inteiro) é aceito: a medição publica blocos fixos de 28 dias',
      'parametro_invalido',
    )
    return
  }
  const agregado = await lerAgregadoDaMedicao(bloco)
  if (!agregado) {
    responderErro(res, 404, 'bloco ainda não fechado ou inexistente', 'bloco_indisponivel')
    return
  }
  res.json(agregado)
})
adminRouter.get('/users', requireRole('admin', 'support'), async (_req, res) => {
  res.json(await usersRepo.list())
})

adminRouter.get('/users/:id', requireRole('admin', 'support'), async (req, res) => {
  // F11-04: `asUserId` é um cast de marca, não uma validação — o formato nunca era conferido.
  const p = parseOr400(idParamSchema, req.params, res)
  if (!p) return
  const target = asUserId(p.id)
  const user = await usersRepo.get(target)
  if (!user) {
    res.status(404).json({ error: 'usuário não encontrado' })
    return
  }
  res.json({ user, subscription: await subscriptionsRepo.getActive(target) })
})

/**
 * A CALIBRAÇÃO DO FSRS DE UM USUÁRIO (change `modelo-do-aluno-e-dados`, tarefa 1.3): o que o
 * agendador previu contra o que a pessoa lembrou, por faixa de retenção prevista, com o erro
 * resumido, no geral e por origem da nota (Revisão ou qual jogo). Só leitura: é a medida que vem
 * ANTES de qualquer ajuste de pesos ou de meta. `?repeticoes=1` inclui as repetições do mesmo
 * cartão no mesmo dia (por padrão só a primeira nota do dia conta).
 */
adminRouter.get('/calibracao/:id', requireRole('admin', 'support'), async (req, res) => {
  const p = parseOr400(idParamSchema, req.params, res)
  if (!p) return
  res.json(await calibracaoDoUsuario(asUserId(p.id), { soPrimeiraDoDia: req.query.repeticoes !== '1' }))
})

// ── Escrita (só admin) ───────────────────────────────────────────────────────
const patchSchema = z
  .object({
    role: z.enum(['user', 'admin', 'support']).optional(),
    status: z.enum(['active', 'suspended']).optional(),
  })
  .strip()

adminRouter.patch('/users/:id', requireRole('admin'), async (req, res) => {
  const parsed = patchSchema.safeParse(req.body ?? {})
  if (!parsed.success || (parsed.data.role === undefined && parsed.data.status === undefined)) {
    res.status(400).json({ error: 'informe role e/ou status válidos' })
    return
  }
  // Fase 4: `asUserId` é cast de marca, não validação — o `:id` chegava cru ao `usersRepo`, do
  // mesmo jeito que o `GET /users/:id` acima já corrigira. As rotas de ESCRITA ficaram de fora.
  const p = parseOr400(idParamSchema, req.params, res)
  if (!p) return
  const target = asUserId(p.id)
  // Gere só contas EXISTENTES: sem isto, `ensure`/`setRole` criariam uma conta-fantasma e poderiam
  // pré-atribuir 'admin' a um `sub` que nem se cadastrou (pré-provisionamento de privilégio).
  if (!(await usersRepo.get(target))) {
    res.status(404).json({ error: 'usuário não encontrado' })
    return
  }
  // Anti-self-lockout: o admin não remove o PRÓPRIO acesso (evita se trancar para fora).
  if (
    target === req.userId &&
    (parsed.data.status === 'suspended' || parsed.data.role === 'user' || parsed.data.role === 'support')
  ) {
    res.status(400).json({ error: 'não é possível remover o próprio acesso de admin' })
    return
  }
  if (parsed.data.role) await usersRepo.setRole(target, parsed.data.role)
  if (parsed.data.status) await usersRepo.setStatus(target, parsed.data.status)
  log('info', {
    event: 'admin_usuario_alterado',
    usuario: await pseudonimoDoUsuario(req.userId),
    alvo: await pseudonimoDoUsuario(target),
    papel: parsed.data.role,
    situacao: parsed.data.status,
  })
  res.json(await usersRepo.get(target))
})

/* Deriva da matriz: o admin concede QUALQUER plano dela, inclusive os que ainda não estão à venda
   (planos v3). O nome antigo (`pro`) de um script de operação escrito antes da matriz
   v2 é lido como o atual — conceder "pro" hoje é conceder o Premium, não um 400 no meio do suporte. */
const planSchema = z
  .object({
    plan: z.preprocess(
      (v) => normalizarPlano(v) ?? v,
      z.enum(PLANOS_DE_ASSINATURA as unknown as [PlanoDeAssinatura, ...PlanoDeAssinatura[]]),
    ),
    /* A versão da matriz da concessão. Sem ela, vale a da conta que recebe (`versaoDaMatrizDaConta`). */
    matriz: z.enum(['atual', 'v5']).optional(),
  })
  .strip()

adminRouter.patch('/users/:id/plan', requireRole('admin'), async (req, res) => {
  const parsed = planSchema.safeParse(req.body ?? {})
  if (!parsed.success) {
    res.status(400).json({ error: 'plan inválido' })
    return
  }
  // Fase 4: idem — `:id` cru até aqui.
  const p = parseOr400(idParamSchema, req.params, res)
  if (!p) return
  const target = asUserId(p.id)
  if (!(await usersRepo.get(target))) {
    res.status(404).json({ error: 'usuário não encontrado' })
    return
  }
  let matriz: VersaoDaMatriz
  try {
    matriz = parsed.data.matriz ?? (await versaoDaMatrizDaConta(target))
  } catch (err) {
    if (!(err instanceof MatrizIndisponivel)) throw err
    res
      .status(503)
      .json({ error: 'a matriz de planos não pôde ser decidida; diga a versão em "matriz" ou tente de novo' })
    return
  }
  log('info', {
    event: 'admin_plano_concedido',
    usuario: await pseudonimoDoUsuario(req.userId),
    alvo: await pseudonimoDoUsuario(target),
    plano: parsed.data.plan,
    situacao: `matriz_${matriz}`,
  })
  res.json(await subscriptionsRepo.upsert(target, concessaoDoOperador(parsed.data.plan, matriz)))
})

/**
 * O DIÁRIO DE ERROS, finalmente lido por alguém (E4). Até aqui ele gravava em disco e a leitura era
 * grep manual via SSH — "ninguém é acordado" (diarioDeErros.ts). Inclui os erros do CLIENTE, que
 * entram pelo mesmo funil (`POST /api/erros-do-cliente`).
 */
/**
 * RECONCILIAR ARMAZENAMENTO DE TODO MUNDO — o runner do `STORAGE_RECONCILE_MODE=job`.
 *
 * A varredura (O(n sessões), com `stat`/`HEAD` por arquivo) morava dentro de
 * `GET /api/me/entitlements`, ou seja, era paga pela latência de quem estava usando o app
 * (auditoria de 2026-09-07, achado A33). Com o modo `job` ela sai desse caminho — e precisa de
 * alguém que a chame, senão o modo vira um interruptor de desligar em silêncio. Este é o alguém:
 * um cron do deploy bate aqui.
 *
 * Sequencial de propósito: é trabalho de limpeza, e paralelizar `stat` sobre o mesmo disco só
 * antecipa a contenção que a mudança existe para evitar.
 */
adminRouter.post('/armazenamento/reconciliar', requireRole('admin'), async (_req, res) => {
  // Todo mundo (`horas: 0`: qualquer contador conta como vencido), pelo mesmo caminho do job do registro.
  const r = await reconciliarVencidos({ limite: Number.MAX_SAFE_INTEGER, horas: 0 })
  res.json({
    modo: modoDeReconciliacao(),
    reconciliados: r.reconciliados,
    total: r.candidatos,
    porUsuario: r.porUsuario,
  })
})

adminRouter.get('/erros', requireRole('admin'), (req, res) => {
  const limite = Math.min(500, Math.max(1, Number(req.query.limite) || 100))
  const { dir, erros } = lerUltimosErros(limite)
  if (dir === null) {
    res.json({ diario: 'desligado (ERROS_DIR=off ou sink não registrado)', erros: [] })
    return
  }
  res.json({ diario: dir, total: erros.length, erros })
})

/** Os números agregados do dono — contagens das tabelas existentes, sem telemetria nova. */
adminRouter.get('/resumo', requireRole('admin'), async (_req, res) => {
  res.json(await resumoDoDono())
})

/**
 * EVENTOS DE COBRANÇA QUE NÃO TIVERAM EFEITO (auditoria de 2026-09-07, A05).
 *
 * O webhook responde 200 mesmo quando não consegue aplicar um pagamento — o Asaas não reentrega
 * um 200, e antes o evento simplesmente sumia num `break`. Agora ele fica `nao-aplicado` com o
 * motivo e o payload guardado, e é daqui que um administrador o vê e o reaplica com a lógica
 * ATUAL (por exemplo, depois de registrar a compra que faltava). Reaplicar é idempotente: evento
 * já `aplicado` responde `repetido` sem efeito.
 */
adminRouter.get('/billing/pendentes', requireRole('admin', 'support'), async (_req, res) => {
  res.json(await billingEventsRepo.listarPendentes())
})

adminRouter.post('/billing/reprocessar/:id', requireRole('admin'), async (req, res) => {
  const p = parseOr400(idParamSchema, req.params, res)
  if (!p) return
  const linha = await billingEventsRepo.ler(p.id)
  if (!linha) {
    res.status(404).json({ error: 'evento não encontrado' })
    return
  }
  if (linha.estado === 'aplicado') {
    res.json({ ok: true, repetido: true, estado: 'aplicado' })
    return
  }
  if (!linha.payload) {
    res.status(409).json({ error: 'evento sem payload guardado — anterior ao registro de estado' })
    return
  }

  let ev
  try {
    ev = eventoSchema.parse(JSON.parse(linha.payload))
  } catch {
    res.status(409).json({ error: 'payload guardado fora da forma esperada' })
    return
  }
  // `undefined` mantém o verificador padrão (GAP-011); `true` autoriza os eventos internos, como o
  // estorno do arrependimento que o Asaas recusou na primeira tentativa.
  const r = await aplicarEvento(ev, req.requestId, undefined, true)
  await billingEventsRepo.registrarResultado(linha.id, r.estado, r.motivo)
  res.json({ ok: r.estado === 'aplicado', estado: r.estado, motivo: r.motivo })
})

// ── Feature flags (Fase 6b) ─────────────────────────────────────────────────

/**
 * As flags CRUAS — regras, listas de ids, percentual, payload e quem mexeu por último. É a única
 * porta em que as regras aparecem: `GET /api/flags` (pública) só devolve o resultado avaliado.
 */
adminRouter.get('/flags', requireRole('admin', 'support'), async (_req, res) => {
  res.json(await listarFlagsCruas())
})

const alteracaoDeFlagSchema = z
  .object({
    descricao: z.string().max(300).optional(),
    habilitada: z.boolean().optional(),
    regras: z.unknown().optional(),
    payload: z.unknown().optional(),
  })
  .strict()

/**
 * Cria ou altera UMA flag (merge com a anterior: mande só o que muda). As regras e o payload são
 * validados em `definirFlag` — payload de `oferta_planos` pelo schema de ofertas —, e a escrita
 * deixa rastro: `atualizado_por` = este admin, e o evento `flag_alterada` no log.
 */
adminRouter.put('/flags/:chave', requireRole('admin'), async (req, res) => {
  const corpo = alteracaoDeFlagSchema.safeParse(req.body ?? {})
  if (!corpo.success) {
    res.status(400).json({ error: 'corpo inválido: descricao, habilitada, regras e/ou payload' })
    return
  }
  try {
    res.json(await definirFlag(String(req.params.chave), corpo.data, req.userId))
  } catch (err) {
    if (err instanceof ErroDeFlag) {
      res.status(400).json({ error: err.message, detalhes: err.detalhes })
      return
    }
    throw err
  }
})
