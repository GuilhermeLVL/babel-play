/**
 * O LADO DO RESPONSÁVEL (montado em `/api/responsavel`, atrás do auth) — Fase 4 do lançamento.
 *
 * O responsável recebe o link do convite (`/responsavel?token=…`), entra na PRÓPRIA conta (tem de
 * ser adulto declarado) e aceita. Aceitar vincula a conta do menor à dele (ECA Digital art. 24) e,
 * abaixo de 12 anos, registra o consentimento ESPECÍFICO — quem, quando e o texto aceito (LGPD art.
 * 14 §1º). Depois, é ele quem paga pelo menor (`POST /api/billing/assinar` com `paraUsuario`).
 *
 * O TOKEN é de uso único e expira: guardado só como hash, e o aceite é uma instrução condicional
 * (`vinculosRepo.aceitar`). As tentativas recusadas (não adulto, a própria conta, sem o
 * consentimento) NÃO gastam o token — o responsável de verdade ainda consegue aceitar.
 */
import { Router } from 'express'
import { z } from 'zod'

import { LIMITES_DO_RELATO, vagasNaFamilia } from '../../src/core/familia/familia'
import { FAMILIA, FLAG_VENDA_FAMILIA } from '../../src/core/planos'
import { contaRepo } from '../db/repositories/conta'
import { familiaRepo } from '../db/repositories/familia'
import { idadesRepo } from '../db/repositories/idades'
import { subscriptionsRepo } from '../db/repositories/subscriptions'
import { usersRepo } from '../db/repositories/users'
import { vinculosRepo } from '../db/repositories/vinculos'
import { emailDaRequisicao } from '../lib/auth'
import { asUserId } from '../lib/authContext'
import { textoParaFaixa, VERSAO_DO_CONSENTIMENTO } from '../lib/consentimentoDoResponsavel'
import { getPlanForUser } from '../lib/entitlements'
import { erroDeRota } from '../lib/erroDeRota'
import { menoresDoGrupo, MENSAGENS_DA_FAMILIA, podeGerirFamilia, resumoDaSemana } from '../lib/familia'
import { membroVigente, responsavelVigente } from '../lib/familiaTeto'
import { flagLigada } from '../lib/flags'
import { ehAdultoDeclarado, faixaEtaria } from '../lib/idade'
import { log } from '../lib/logger'
import { responderErro } from '../lib/respostaDeErro'
import { semTeto } from '../lib/tetoDoR2'
import { janelaDoDia } from '../lib/usageQuota'
import { parseOr400 } from '../validation'
import { armazenamentoDeMidia } from './sessions'

export const responsavelRouter = Router({ caseSensitive: true })

const tokenSchema = z.string().min(16).max(128)

type Convite = NonNullable<Awaited<ReturnType<typeof vinculosRepo.porToken>>>

/** O convite vale? Responde o erro e devolve `null` quando não. */
async function conviteValido(token: unknown, res: import('express').Response): Promise<Convite | null> {
  const t = tokenSchema.safeParse(token)
  if (!t.success) {
    responderErro(res, 404, 'convite inválido', 'convite_invalido')
    return null
  }
  const c = await vinculosRepo.porToken(t.data)
  if (!c || c.revogadoEm) {
    responderErro(res, 404, 'convite inválido ou substituído por um mais novo', 'convite_invalido')
    return null
  }
  if (c.usadoEm) {
    responderErro(res, 410, 'este convite já foi usado', 'convite_usado')
    return null
  }
  if (c.expiraEm <= Date.now()) {
    responderErro(res, 410, 'este convite expirou; peça um novo', 'convite_expirado')
    return null
  }
  return c
}

/** O que o responsável vê antes de aceitar: de quem é o pedido e o texto que vai aceitar. */
responsavelRouter.get('/convite', async (req, res) => {
  try {
    const c = await conviteValido(req.query.token, res)
    if (!c || !c.userId) return
    const menor = await usersRepo.get(asUserId(c.userId))
    const faixa = faixaEtaria(await idadesRepo.nascimento(asUserId(c.userId)))
    const exigeConsentimentoEspecifico = faixa === 'menor-12'
    res.json({
      nomeDoMenor: menor?.displayName ?? null,
      faixa,
      exigeConsentimentoEspecifico,
      textoDoConsentimento: textoParaFaixa(exigeConsentimentoEspecifico),
      versao: VERSAO_DO_CONSENTIMENTO,
      expiraEm: c.expiraEm,
    })
  } catch (err) {
    res
      .status(500)
      .json({ error: erroDeRota(err, { status: 500, event: 'responsavel_error', requestId: req.requestId }) })
  }
})

const aceiteSchema = z
  .object({
    token: tokenSchema,
    nomeDoResponsavel: z.string().trim().min(2).max(120),
    declaroSerResponsavelLegal: z.literal(true),
    consentimentoEspecifico: z.boolean().optional(),
    versaoDoConsentimento: z.string().max(40).optional(),
  })
  .strip()

responsavelRouter.post('/aceitar', async (req, res) => {
  const p = aceiteSchema.safeParse(req.body ?? {})
  if (!p.success) {
    responderErro(res, 400, 'confirme o nome e que você é o responsável legal', 'aceite_invalido')
    return
  }
  try {
    const c = await conviteValido(p.data.token, res)
    if (!c || !c.userId) return
    const menorId = asUserId(c.userId)

    if (menorId === req.userId) {
      responderErro(res, 403, 'o convite precisa ser aceito pela conta do responsável, não pela sua', 'mesma_conta')
      return
    }
    /* QUEM ACEITA É QUEM RECEBEU. O link vai ao e-mail que o menor digitou, e o token era a única prova: um adolescente
       criava uma segunda conta, declarava 18+ e se "autorizava" (e, abaixo de 12, fraudava o consentimento do art. 14).
       Agora o e-mail da conta que aceita (claim já verificada do JWT) precisa ser o do convite. */
    const doConvite = c.emailDoResponsavel.trim().toLowerCase()
    const de = (emailDaRequisicao(req) ?? '').trim().toLowerCase()
    if (!de || de !== doConvite) {
      responderErro(
        res,
        403,
        'este convite foi enviado para outro e-mail; entre com a conta desse e-mail para aceitar',
        'convite_de_outro_email',
      )
      return
    }
    const quem = await ehAdultoDeclarado(req.userId)
    if (!quem.informado) {
      responderErro(res, 403, 'informe a sua data de nascimento antes de aceitar', 'idade_nao_informada')
      return
    }
    if (!quem.adulto) {
      responderErro(res, 403, 'só um adulto (18 anos ou mais) pode ser o responsável', 'responsavel_nao_adulto')
      return
    }

    const menor = await usersRepo.get(menorId)
    const exigeConsentimentoEspecifico = faixaEtaria(await idadesRepo.nascimento(menorId)) === 'menor-12'
    if (exigeConsentimentoEspecifico) {
      if (p.data.consentimentoEspecifico !== true) {
        responderErro(
          res,
          400,
          'para menores de 12 anos, é preciso marcar o consentimento específico',
          'consentimento_obrigatorio',
        )
        return
      }
      if (p.data.versaoDoConsentimento && p.data.versaoDoConsentimento !== VERSAO_DO_CONSENTIMENTO) {
        responderErro(
          res,
          409,
          'o texto do consentimento mudou; recarregue a página e leia de novo',
          'versao_desatualizada',
        )
        return
      }
    }

    const ok = await vinculosRepo.aceitar(p.data.token, {
      responsavelUserId: req.userId,
      nomeDoResponsavel: p.data.nomeDoResponsavel,
      // O texto gravado é SEMPRE o da faixa: também o vínculo de 12–15 fica registrado com o que foi lido.
      consentimento: { versao: VERSAO_DO_CONSENTIMENTO, texto: textoParaFaixa(exigeConsentimentoEspecifico) },
    })
    if (!ok) {
      responderErro(res, 410, 'este convite acabou de ser usado ou expirou', 'convite_usado')
      return
    }
    /* O VÍNCULO MUDOU DE MÃOS: se o menor estava na Família de OUTRO responsável, sai dela agora (a linha e as contagens). O
       responsável antigo perde a autoridade na hora, não na próxima leitura. */
    const noGrupo = await familiaRepo.doMembro(menorId)
    if (noGrupo && noGrupo.userId !== req.userId) await familiaRepo.remover(asUserId(noGrupo.userId), menorId)
    log('info', { event: 'responsavel_vinculado', requestId: req.requestId })
    res.json({ ok: true, nomeDoMenor: menor?.displayName ?? null, menorId })
  } catch (err) {
    res
      .status(500)
      .json({ error: erroDeRota(err, { status: 500, event: 'responsavel_error', requestId: req.requestId }) })
  }
})

/** Os menores vinculados a mim — para eu assinar ou comprar por eles. */
responsavelRouter.get('/vinculados', async (req, res) => {
  try {
    const lista = await vinculosRepo.menoresDoResponsavel(req.userId)
    res.json({
      vinculados: lista.map((v) => ({
        menorId: v.menorId,
        nome: v.nome,
        faixa: faixaEtaria(v.nascimento),
        desde: v.desde,
      })),
    })
  } catch (err) {
    res
      .status(500)
      .json({ error: erroDeRota(err, { status: 500, event: 'responsavel_error', requestId: req.requestId }) })
  }
})

/* ──────────────── A FAMÍLIA (openspec `economia-de-uso`, D6/2.10; atrás da flag `venda_familia`) ────────────────
 *
 * O responsável com o plano Família monta o grupo (até 5 pessoas contando ele), define o teto diário de nuvem de cada
 * menor (padrão 30 min), lê o resumo semanal AGREGADO e pode apagar tudo de um menor com um toque. Todas as rotas passam
 * por `podeGerirFamilia` (flag, adulto declarado e plano Família) e só mexem em menores cujo VÍNCULO o responsável
 * aceitou: a posse é conferida em cada uma (`responsavelVigente`/`membroVigente`: ainda menor E vínculo aceito ATUAL dele),
 * nunca pelo id que vem no corpo ou na URL.
 * O relato do dia é do APARELHO DO MENOR e vem por `POST /familia/relato-do-dia`.
 */

const menorIdSchema = z.string().min(1).max(128)
const tetoSchema = z.number().int().min(FAMILIA.tetoMinimoMin).max(FAMILIA.tetoMaximoMin)
const incluirSchema = z.object({ menorId: menorIdSchema, tetoNuvemMin: tetoSchema.optional() }).strict()
const tetoDoMenorSchema = z.object({ tetoNuvemMin: tetoSchema }).strict()
const apagarSchema = z.object({ confirmar: z.literal(true) }).strict()
const relatoSchema = z
  .object({
    dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    aoVivoMin: z.number().int().min(0).max(LIMITES_DO_RELATO.aoVivoMin),
    revisoes: z.number().int().min(0).max(LIMITES_DO_RELATO.revisoes),
    metas: z.number().int().min(0).max(LIMITES_DO_RELATO.metas),
  })
  .strict()

const erro500DaFamilia = (req: import('express').Request, res: import('express').Response, err: unknown) =>
  res
    .status(500)
    .json({ error: erroDeRota(err, { status: 500, event: 'responsavel_familia_error', requestId: req.requestId }) })

/** O menor da URL é do grupo deste responsável (e o vínculo segue aceito)? Responde o erro e devolve `null` se não. */
async function menorDoGrupoOuErro(
  req: import('express').Request,
  res: import('express').Response,
  menorId: unknown,
): Promise<ReturnType<typeof asUserId> | null> {
  const id = menorIdSchema.safeParse(menorId)
  if (!id.success) {
    responderErro(res, 400, 'menor inválido', 'menor_invalido')
    return null
  }
  const menor = asUserId(id.data)
  /* A AUTORIDADE É RECONFERIDA EM CADA AÇÃO (revisão de segurança de 28/11/2026): a linha do grupo existe E o alvo ainda é menor
     E o vínculo aceito ATUAL dele é deste responsável (`membroVigente`, que apaga a linha de quem fez 18 ou trocou de
     responsável). */
  if (!(await membroVigente(await familiaRepo.doGrupo(req.userId, menor)))) {
    /* Mesma resposta para "não é seu" e "não existe": nada de sondar contas alheias. */
    responderErro(res, 404, MENSAGENS_DA_FAMILIA.naoEstaNoGrupo, 'fora_da_familia')
    return null
  }
  return menor
}

/** O grupo: as regras, as vagas e cada menor com o teto e o que a nuvem de hoje já gastou. */
responsavelRouter.get('/familia', async (req, res) => {
  try {
    const portas = await podeGerirFamilia(req, res, { semPlano: true })
    if (!portas) return
    const menores = await menoresDoGrupo(req.userId)
    res.json({
      planoVigente: portas.planoVigente,
      maxPessoas: FAMILIA.maxPessoas,
      tetoPadraoMin: FAMILIA.tetoPadraoMin,
      tetoMaximoMin: FAMILIA.tetoMaximoMin,
      vagas: vagasNaFamilia(menores.length),
      menores,
    })
  } catch (err) {
    erro500DaFamilia(req, res, err)
  }
})

/** Põe um menor vinculado no grupo. A sexta pessoa é 409 `grupo_cheio`. */
responsavelRouter.post('/familia/menores', async (req, res) => {
  const corpo = parseOr400(incluirSchema, req.body, res)
  if (!corpo) return
  try {
    if (!(await podeGerirFamilia(req, res))) return
    const menor = asUserId(corpo.menorId)
    if (!(await responsavelVigente(req.userId, menor))) {
      responderErro(res, 403, MENSAGENS_DA_FAMILIA.semVinculo, 'sem_vinculo')
      return
    }
    /* A linha que sobrou de um responsável ANTIGO (o vínculo mudou de mãos) sai antes: ela não dá mais autoridade a ninguém. */
    await membroVigente(await familiaRepo.doMembro(menor))
    const r = await familiaRepo.incluir(req.userId, menor, corpo.tetoNuvemMin ?? FAMILIA.tetoPadraoMin)
    if (r === 'grupo_cheio') {
      responderErro(res, 409, MENSAGENS_DA_FAMILIA.grupoCheio, 'grupo_cheio')
      return
    }
    if (r === 'em_outro_grupo') {
      responderErro(res, 409, MENSAGENS_DA_FAMILIA.emOutroGrupo, 'em_outro_grupo')
      return
    }
    res.status(r === 'incluido' ? 201 : 200).json({ ok: true, menores: await menoresDoGrupo(req.userId) })
  } catch (err) {
    erro500DaFamilia(req, res, err)
  }
})

/** O teto diário de nuvem do menor (0 a 120 min). */
responsavelRouter.patch('/familia/menores/:menorId', async (req, res) => {
  const corpo = parseOr400(tetoDoMenorSchema, req.body, res)
  if (!corpo) return
  try {
    const portas = await podeGerirFamilia(req, res, { semPlano: true })
    if (!portas) return
    const menor = await menorDoGrupoOuErro(req, res, req.params.menorId)
    if (!menor) return
    /* Plano vencido: só REDUZIR o teto (nunca subir): o responsável tira acesso sem precisar pagar. */
    if (!portas.planoVigente) {
      const atual = await familiaRepo.doGrupo(req.userId, menor)
      if (!atual || corpo.tetoNuvemMin > Number(atual.tetoNuvemMin)) {
        responderErro(res, 403, MENSAGENS_DA_FAMILIA.semPlano, 'sem_plano_familia')
        return
      }
    }
    if (!(await familiaRepo.definirTeto(req.userId, menor, corpo.tetoNuvemMin))) {
      responderErro(res, 404, MENSAGENS_DA_FAMILIA.naoEstaNoGrupo, 'fora_da_familia')
      return
    }
    res.json({ ok: true, menores: await menoresDoGrupo(req.userId) })
  } catch (err) {
    erro500DaFamilia(req, res, err)
  }
})

/** Tira o menor do grupo (o vínculo com o responsável continua) e apaga as contagens dele. */
responsavelRouter.delete('/familia/menores/:menorId', async (req, res) => {
  try {
    /* Tirar do grupo reduz acesso: vale também com o plano vencido. */
    if (!(await podeGerirFamilia(req, res, { semPlano: true }))) return
    const menor = await menorDoGrupoOuErro(req, res, req.params.menorId)
    if (!menor) return
    await familiaRepo.remover(req.userId, menor)
    res.json({ ok: true, menores: await menoresDoGrupo(req.userId) })
  } catch (err) {
    erro500DaFamilia(req, res, err)
  }
})

/**
 * O RESUMO DA SEMANA que acabou (segunda a domingo): minutos de Ao vivo, revisões e metas do dia de cada menor. Só números
 * e o nome que o responsável já conhece: nenhuma transcrição, palavra, nome de vídeo ou texto livre.
 */
responsavelRouter.get('/familia/resumo-semanal', async (req, res) => {
  try {
    if (!(await podeGerirFamilia(req, res))) return
    res.json(await resumoDaSemana(req.userId))
  } catch (err) {
    erro500DaFamilia(req, res, err)
  }
})

/**
 * APAGAR TUDO DE UM MENOR, COM UM TOQUE (`{ "confirmar": true }`): é a exclusão da conta do menor (todas as tabelas com
 * os dados dele e os arquivos de mídia, o mesmo `contaRepo.excluir` do `DELETE /api/me`), que também desfaz o vínculo e
 * a linha dele no grupo. O LOGIN do menor continua existindo (ao entrar, nasce uma conta vazia e restrita, sem nuvem
 * até um novo convite). Recusa com 409 `assinatura_ativa` se o menor tem uma assinatura com cobrança no provedor: cancelar
 * é do fluxo de assinatura, nunca um efeito colateral aqui. Só o responsável vinculado e com a Família; nunca outro.
 */
responsavelRouter.post('/familia/menores/:menorId/apagar', async (req, res) => {
  const corpo = parseOr400(apagarSchema, req.body, res)
  if (!corpo) return
  try {
    if (!(await podeGerirFamilia(req, res))) return
    const menor = await menorDoGrupoOuErro(req, res, req.params.menorId)
    if (!menor) return
    const sub = await subscriptionsRepo.getActive(menor)
    if (sub?.providerSubscriptionId || sub?.providerInstallmentId) {
      responderErro(
        res,
        409,
        'este menor tem uma assinatura com cobrança ativa; cancele a assinatura antes de apagar os dados',
        'assinatura_ativa',
      )
      return
    }
    const arquivos = await contaRepo.midia(menor)
    const falhas: string[] = []
    for (const nome of arquivos) {
      try {
        await semTeto(armazenamentoDeMidia()).remover(nome)
      } catch {
        falhas.push(nome)
      }
    }
    const relatorio = await contaRepo.excluir(menor)
    log('info', { event: 'familia_menor_apagado', total: relatorio.totalDeLinhas, requestId: req.requestId })
    if (falhas.length) {
      res.status(500).json({
        ok: false,
        error: `os dados foram apagados, mas ${falhas.length} arquivo(s) de mídia não puderam ser removidos`,
        code: 'midia_nao_apagada',
      })
      return
    }
    res.json({ ok: true, apagado: true, menores: await menoresDoGrupo(req.userId) })
  } catch (err) {
    erro500DaFamilia(req, res, err)
  }
})

/**
 * O RELATO DO DIA, do APARELHO DO MENOR: só três contagens (minutos de Ao vivo, revisões e metas do dia fechadas) e a data
 * (de hoje até 7 dias atrás, no dia local do servidor). Quem não está num grupo recebe 204 e nada é gravado. Com a flag
 * `venda_familia` desligada, 404. Sem texto: o `strict()` do esquema recusa qualquer campo a mais.
 */
responsavelRouter.post('/familia/relato-do-dia', async (req, res) => {
  const corpo = parseOr400(relatoSchema, req.body, res)
  if (!corpo) return
  try {
    if (!(await flagLigada(req, FLAG_VENDA_FAMILIA))) {
      responderErro(res, 404, MENSAGENS_DA_FAMILIA.indisponivel, 'familia_indisponivel')
      return
    }
    /* Só grava enquanto o grupo tem finalidade: o menor ainda é do responsável (`membroVigente`) E o responsável ainda tem o
       plano Família em vigor. Plano cancelado ou vencido: nada é gravado (LGPD, necessidade), mas o grupo não é desfeito. */
    const linha = await membroVigente(await familiaRepo.doMembro(req.userId))
    if (!linha || (await getPlanForUser(asUserId(linha.userId))) !== 'familia') {
      res.status(204).end()
      return
    }
    const hoje = await janelaDoDia(req.userId)
    const maisVelho = new Date(Date.parse(`${hoje}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10)
    if (corpo.dia > hoje || corpo.dia < maisVelho) {
      responderErro(res, 400, 'a data do relato está fora do prazo', 'dia_fora_do_prazo')
      return
    }
    await familiaRepo.relatar(req.userId, corpo, FAMILIA.diasDeAtividadeGuardados)
    res.status(204).end()
  } catch (err) {
    erro500DaFamilia(req, res, err)
  }
})
