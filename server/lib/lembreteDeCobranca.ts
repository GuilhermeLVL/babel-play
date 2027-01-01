/**
 * O LEMBRETE DA COBRANÇA, pelo e-mail do próprio Frasy: o que vence nos próximos 3 dias, com o valor, a data, o link da
 * fatura e como cancelar.
 *
 * POR QUE EXISTE: os avisos do Asaas são cobrados por cobrança. Com o Resend configurado, `criarCliente` os desliga e
 * este job os substitui; sem o Resend, nada muda e o Asaas segue avisando.
 *
 * UMA VEZ POR COBRANÇA: a marca `lembrete:<id da cobrança>` entra em `billing_events` ANTES do envio (a mesma
 * disciplina do webhook). Envio que falha desfaz a marca, e a passada do dia seguinte tenta de novo, dentro dos 3 dias.
 *
 * SÓ QUEM RENOVA: assinatura `active`, sem cancelamento marcado. O checkout aberto e não pago (`trialing`) não recebe
 * cobrança por e-mail, e o 12x no cartão não renova. O log nunca leva o destinatário.
 */
import { and, asc, eq, gte, isNotNull, isNull, lte, or } from 'drizzle-orm'

import { db } from '../db/db'
import { billingEventsRepo } from '../db/repositories/billingEvents'
import { subscriptions, users } from '../db/schema'
import { type CobrancaListadaAsaas, linkDoAsaas, listarCobrancasDaAssinatura } from './asaas'
import { configDoResend, lerAppUrl } from './config'
import { log } from './logger'

/** 12h UTC = 9h de Brasília: ninguém recebe cobrança de madrugada. */
export const HORA_UTC_DO_LEMBRETE = 12
const DIAS_ANTES_DO_VENCIMENTO = 3
/** Assinantes por passada; a janela de 3 dias dá mais de uma passada para cada cobrança. */
const LIMITE_POR_PASSADA = 300
const DIA = 86_400_000
const URL_DO_RESEND = 'https://api.resend.com/emails'

interface Lembrete {
  valor: number
  /** `AAAA-MM-DD`. */
  vencimento: string
  link: string
  /** O cartão é cobrado sozinho; Pix e boleto a pessoa precisa pagar. */
  noCartao: boolean
  /** Onde cancelar (a tela Sua assinatura), se o endereço do app for conhecido. */
  ondeCancelar: string | null
}

const escapar = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function montarLembrete(l: Lembrete): { assunto: string; texto: string; html: string } {
  const valor = `R$ ${l.valor.toFixed(2).replace('.', ',')}`
  const data = l.vencimento.split('-').reverse().join('/')
  const linhas = [
    'Olá,',
    l.noCartao
      ? `A sua assinatura do Frasy renova em ${data}. O valor de ${valor} será cobrado no cartão que você já usa; não precisa fazer nada.`
      : `A cobrança da sua assinatura do Frasy, de ${valor}, vence em ${data}.`,
  ]
  const fatura = l.noCartao ? 'Ver a fatura' : 'Abrir a fatura para pagar'
  const cancelar = `Não quer continuar? Cancele quando quiser, sem multa, em Planos → Sua assinatura, dentro do app. Cancelando antes de ${data}, esta cobrança não é feita.`
  const rodape = 'Frasy — mensagem automática. Dúvidas: contato@frasy.com.br'
  const p = (s: string) => `<p>${escapar(s)}</p>`
  return {
    assunto: l.noCartao ? `Sua assinatura do Frasy renova em ${data}` : `Sua cobrança do Frasy vence em ${data}`,
    texto: [...linhas, `${fatura}: ${l.link}`, cancelar, ...(l.ondeCancelar ? [l.ondeCancelar] : []), rodape].join(
      '\n\n',
    ),
    html: [
      '<!doctype html><html lang="pt-BR"><body style="font-family:sans-serif;line-height:1.5;color:#1a1a1a">',
      ...linhas.map(p),
      `<p><a href="${escapar(l.link)}">${fatura}</a></p>`,
      p(cancelar),
      ...(l.ondeCancelar ? [`<p><a href="${escapar(l.ondeCancelar)}">Abrir Sua assinatura</a></p>`] : []),
      `<p style="color:#666;font-size:12px">${escapar(rodape)}</p>`,
      '</body></html>',
    ].join(''),
  }
}

/** O dia de hoje em Brasília, `AAAA-MM-DD` (o vencimento do Asaas é desse calendário). */
const diaEmBrasilia = (ms: number): string => new Date(ms - 3 * 3_600_000).toISOString().slice(0, 10)

interface ResumoDosLembretes {
  assinantes: number
  enviados: number
  falhas: number
}

export async function enviarLembretes(opts: {
  agora: number
  env?: NodeJS.ProcessEnv
  listar?: (assinaturaId: string) => Promise<CobrancaListadaAsaas[]>
  buscar?: typeof fetch
}): Promise<ResumoDosLembretes> {
  const { agora, env = process.env, listar = listarCobrancasDaAssinatura, buscar = fetch } = opts
  const r: ResumoDosLembretes = { assinantes: 0, enviados: 0, falhas: 0 }
  const resend = configDoResend(env)
  if (!resend) return r

  /* O período pago termina poucos dias depois do vencimento (a folga do webhook): quem vence nos próximos 3 dias tem o
     fim do período dentro de 10. O filtro evita perguntar ao Asaas por quem renova daqui a semanas. */
  const linhas = await db
    .select({ userId: subscriptions.userId, sub: subscriptions.providerSubscriptionId, email: users.email })
    .from(subscriptions)
    .innerJoin(users, eq(users.id, subscriptions.userId))
    .where(
      and(
        eq(subscriptions.provider, 'asaas'),
        eq(subscriptions.status, 'active'),
        isNull(subscriptions.deletedAt),
        isNotNull(subscriptions.providerSubscriptionId),
        isNotNull(users.email),
        or(isNull(subscriptions.cancelAtPeriodEnd), eq(subscriptions.cancelAtPeriodEnd, 0)),
        gte(subscriptions.currentPeriodEnd, agora - DIA),
        lte(subscriptions.currentPeriodEnd, agora + 10 * DIA),
      ),
    )
    .orderBy(asc(subscriptions.currentPeriodEnd), asc(subscriptions.id))
    .limit(LIMITE_POR_PASSADA)
  r.assinantes = linhas.length
  if (linhas.length === LIMITE_POR_PASSADA) log('warn', { event: 'lembrete_cobranca_teto', total: linhas.length })

  const hoje = diaEmBrasilia(agora)
  const ate = diaEmBrasilia(agora + DIAS_ANTES_DO_VENCIMENTO * DIA)
  const base = lerAppUrl(env)?.replace(/\/+$/, '')
  for (const l of linhas) {
    try {
      const cobrancas = await listar(l.sub as string)
      for (const c of cobrancas) {
        const link = linkDoAsaas(c.invoiceUrl)
        if (c.deleted || c.status !== 'PENDING' || !c.dueDate || c.dueDate < hoje || c.dueDate > ate || !link) continue
        const marca = `lembrete:${c.id}`
        if (!(await billingEventsRepo.marcarSeNovo(marca, 'asaas', 'LEMBRETE_DE_COBRANCA', l.userId, c.id))) continue
        const email = montarLembrete({
          valor: c.value,
          vencimento: c.dueDate,
          link,
          noCartao: c.billingType === 'CREDIT_CARD',
          ondeCancelar: base ? `${base}/app/plano/assinatura` : null,
        })
        try {
          const resposta = await buscar(URL_DO_RESEND, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resend.chave}`,
              'Content-Type': 'application/json',
              'Idempotency-Key': marca,
            },
            body: JSON.stringify({
              from: resend.remetente,
              to: [l.email],
              subject: email.assunto,
              text: email.texto,
              html: email.html,
            }),
            signal: AbortSignal.timeout(8_000),
          })
          if (!resposta.ok) throw new Error(`Resend HTTP ${resposta.status}`)
          r.enviados++
        } catch (err) {
          await billingEventsRepo.desmarcar(marca)
          throw err
        }
      }
    } catch {
      // Sem o texto do erro: a resposta do Resend pode repetir o endereço do destinatário.
      r.falhas++
    }
  }
  if (r.falhas > 0) log('error', { event: 'lembrete_cobranca_falhou', provider: 'resend', total: r.falhas })
  return r
}
