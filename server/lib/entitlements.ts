/**
 * ENTITLEMENTS server-side (SaaS Fatia 1) — a AUTORIDADE do plano. O cliente
 * (`src/lib/entitlements.ts`) vira só um hint de UI; a decisão real acontece aqui e (na Fatia 1b)
 * nos proxies de IA. Espelha o shape do cliente + acrescenta `managedCloudLlm` (que o cliente não tem).
 *
 * Fonte do plano (ordem): (1) `subscriptions` (fonte da verdade; o billing escreve aqui); (2) o teste de
 * 3 dias do Premium (C6, `testes_premium`); (3) default por MODO — público → 'free' (conta nova sem
 * assinatura), local/self-host → 'selfhost'. NÃO honramos
 * `settings.ui.plan` (gravável pelo cliente = escalada A01); para conceder 'premium' sem billing, use a rota admin.
 *
 * Sem `Date.now()` proibido aqui — é módulo Node normal (não script de workflow).
 */
import {
  definicaoDoPlano,
  ehPlanoPago,
  type EntitlementsDoPlano,
  lerVersaoDaMatriz,
  normalizarPlano,
  PLANO_FAMILIA,
  type PlanoEfetivo,
  type VersaoDaMatriz,
} from '../../src/core/planos'
import { familiaRepo } from '../db/repositories/familia'
import { type Subscription, subscriptionsRepo } from '../db/repositories/subscriptions'
import { authRequired } from './auth'
import type { UserId } from './authContext'
import { ehConvidadoNoContexto, memoDoRequest } from './contextoDeConvidado'
import { membroVigente } from './familiaTeto'
import { log } from './logger'
import { planoDoTesteGravado, testeAtivoDe } from './testePremium'

/* O shape é o da MATRIZ, mais o plano: um entitlement novo (`traducaoNuance`, `vozNatural` na matriz
   v2) chega ao servidor, ao `/api/me/entitlements` e ao `hasEntitlement` sem mais uma lista à mão. */
export interface Entitlements extends EntitlementsDoPlano {
  plan: PlanoEfetivo
}

/**
 * A assinatura CONCEDE o plano? Só com LASTRO de pagamento: `active` (webhook confirmou) até o fim do
 * período, e `past_due` na graça (já pagou o período corrente). `trialing` NÃO concede (GAP-001): é o estado
 * que `POST /api/billing/assinar` grava ao INICIAR o checkout, antes de qualquer pagamento — tratá-lo
 * como concessão deixava qualquer conta virar o plano pedido só por clicar em assinar, sem pagar
 * (provado em openspec/audits/2026-09-13-pre-deploy/evidencias/poc-billing.txt). Nada legítimo produz
 * `trialing` como direito: o webhook e a rota admin gravam `active`.
 *
 * `canceled` com `currentPeriodEnd` no FUTURO também concede (Fase 3 do lançamento, Decreto
 * 11.034/2022): cancelar para a RENOVAÇÃO, e o mês que já foi pago continua valendo até o fim. Antes
 * o cancelamento cortava o acesso na hora enquanto a tela prometia "você continua até o fim do
 * período". Quem zera o período é o arrependimento (reembolso = sem período pago) e o estorno.
 *
 * `active` COM PERÍODO GRAVADO também acaba nele (auditoria de 15/10/2026, B1). Antes `active` concedia
 * sem olhar `currentPeriodEnd`: a linha do Asaas que ficasse `active` sem o evento seguinte chegar — o
 * 12x depois da 12ª parcela (o parcelamento não renova), a assinatura removida no Asaas, o RECEIVED
 * atrasado que reativava a cancelada — virava Premium para sempre. Todo `active` que o webhook grava
 * traz o período (ciclo + 5 dias, ou o ano do 12x); a renovação chega como outro pagamento confirmado,
 * que estica o fim. O discriminador é o PERÍODO, e não `provider = 'asaas'`: o plano dado pelo admin
 * (rota admin e `contas plano`) grava `active` SEM período, e pode cair numa linha que já tem
 * `provider = 'asaas'` (a pessoa abriu um checkout antes) — exigir período pelo provedor revogaria a
 * concessão do operador. Sem período = concessão sem fim, como sempre foi.
 */
function subConcede(sub: Subscription): boolean {
  if (sub.status === 'active') return sub.currentPeriodEnd == null || sub.currentPeriodEnd > Date.now()
  const periodoPagoAFrente = sub.currentPeriodEnd != null && sub.currentPeriodEnd > Date.now()
  if ((sub.status === 'past_due' || sub.status === 'canceled') && periodoPagoAFrente) return true
  return false // 'trialing' (não pago), cancelada sem período à frente ou graça expirada → free
}

/**
 * O plano efetivo E DE ONDE ELE VEM: `teste` não-nulo = o Premium é o do teste de 3 dias (C6), e só
 * então. A admissão da nuvem precisa da diferença (o teste entra como grátis); a tela, do fim.
 */
export interface PlanoResolvido {
  plano: PlanoEfetivo
  teste: { terminaEm: number } | null
  /**
   * A VERSÃO DA MATRIZ do plano concedido (revisão de segurança de 28/11/2026): a gravada pelo webhook na assinatura
   * (`matriz_do_plano`) ou no início do teste (`testes_premium.matriz`). Nunca a flag de agora: as cotas de quem pagou na v5
   * são as da v5, e as de quem pagou na atual são as da atual, qualquer que seja a regra da flag hoje.
   */
  matriz: VersaoDaMatriz
}

/** A versão gravada, com o desconhecido (linha editada à mão) lido como `atual` — e com rastro. */
function matrizDaLinha(v: string | null | undefined): VersaoDaMatriz {
  const versao = lerVersaoDaMatriz(v)
  if (versao) return versao
  log('warn', { event: 'matriz_desconhecida', error: String(v).slice(0, 40) })
  return 'atual'
}

/**
 * O PLANO DO MENOR DA FAMÍLIA (openspec `economia-de-uso`, D6/2.10): quem está no grupo de um responsável com o plano
 * Família EM VIGOR e não tem plano pago nem teste PRÓPRIO herda o plano Família (na matriz do responsável), e o mês de nuvem,
 * voz e tokens dele é UM SÓ, o do responsável (o pool: `contaDoPool`). Devolve o responsável e a versão da matriz dele, ou
 * `null`. A autoridade é a de sempre (`membroVigente`: ainda menor E vínculo aceito atual dele); plano do responsável
 * cancelado, vencido ou em teste não herda nada. E a herança INTEIRA só vale com a flag `venda_familia` ligada PARA O RESPONSÁVEL
 * (revisão de segurança da onda A, 29/11/2026): a linha de `familia_membros` sobrevive à flag desligada, e o plano Família dado à
 * mão pelo operador também não abre herança sem ela. Falha ao ler a flag = não herda (o lado seguro: o menor fica no Grátis).
 * Memorizada por requisição.
 */
export async function responsavelDoPool(
  userId: UserId,
): Promise<{ responsavel: UserId; matriz: VersaoDaMatriz } | null> {
  if (!authRequired() || ehConvidadoNoContexto(userId)) return null
  return poolDe(userId, null)
}

/** O pool de quem NÃO tem plano próprio; `proprio` já resolvido evita reler `subscriptions` (uma leitura por pergunta). */
async function poolDe(
  userId: UserId,
  proprioJaLido: PlanoResolvido | null,
): Promise<{ responsavel: UserId; matriz: VersaoDaMatriz } | null> {
  return memoDoRequest(userId, 'pool_da_familia', async () => {
    const proprio = proprioJaLido ?? (await resolverPlanoProprio(userId))
    if (proprio.plano !== 'free') return null
    const linha = await membroVigente(await familiaRepo.doMembro(userId))
    if (!linha) return null
    const responsavel = linha.userId as UserId
    if (responsavel === userId) return null
    const dele = await resolverPlanoProprio(responsavel)
    if (dele.plano !== PLANO_FAMILIA || dele.teste !== null) return null
    if (!(await vendaDaFamiliaLigadaPara(responsavel))) return null
    return { responsavel, matriz: dele.matriz }
  })
}

/**
 * QUEM AVALIA a flag `venda_familia` para uma conta. `flags.ts` importa ESTE módulo (o plano do contexto da flag), então a
 * avaliação chega por registro, feito pelo próprio `flags.ts` ao ser carregado (`registrarVendaDaFamilia`), e não por import
 * (seria um ciclo). Sem registro, ninguém herda: o padrão é o lado seguro.
 */
let avaliarVendaDaFamilia: (userId: UserId) => Promise<boolean> = async () => false

/** Registra quem avalia `venda_familia` para uma conta (modo estrito, a falha SOBE). Só `flags.ts` chama. */
export function registrarVendaDaFamilia(avaliar: (userId: UserId) => Promise<boolean>): void {
  avaliarVendaDaFamilia = avaliar
}

/** A flag `venda_familia` avaliada para a conta do RESPONSÁVEL (não a do request), no modo estrito; erro = desligada. */
async function vendaDaFamiliaLigadaPara(responsavel: UserId): Promise<boolean> {
  try {
    return await avaliarVendaDaFamilia(responsavel)
  } catch (err) {
    log('warn', { event: 'familia_flag_indisponivel', error: String((err as Error)?.message ?? err).slice(0, 120) })
    return false
  }
}

/**
 * AS CONTAS DO POOL de `dono`: ele e os menores do grupo que herdam o plano dele AGORA (`responsavelDoPool` igual a ele). Para
 * o que é ESTOQUE da conta (o armazenamento), que não cabe num contador só do responsável: cada conta guarda o próprio contador
 * e o teto vale para a soma. Fora do pool, só a própria conta.
 */
export async function contasDoPool(dono: UserId): Promise<UserId[]> {
  if (!authRequired() || ehConvidadoNoContexto(dono)) return [dono]
  const membros = await familiaRepo.membros(dono)
  const herdeiros: UserId[] = []
  for (const m of membros) {
    const menor = m.membroUserId as UserId
    if (menor !== dono && (await responsavelDoPool(menor))?.responsavel === dono) herdeiros.push(menor)
  }
  return [dono, ...herdeiros]
}

/** De quem é o contador MENSAL desta conta: o do responsável (o pool da Família) ou o dela mesma. */
export async function contaDoPool(userId: UserId): Promise<UserId> {
  return (await responsavelDoPool(userId))?.responsavel ?? userId
}

/** O plano EFETIVO do usuário, resolvido no servidor, com a origem do Premium de teste (e o plano herdado da Família). */
export async function resolverPlano(userId: UserId): Promise<PlanoResolvido> {
  const proprio = await resolverPlanoProprio(userId)
  if (proprio.plano !== 'free') return proprio
  const pool = !authRequired() || ehConvidadoNoContexto(userId) ? null : await poolDe(userId, proprio)
  return pool ? { plano: PLANO_FAMILIA, teste: null, matriz: pool.matriz } : proprio
}

/** O plano que a PRÓPRIA conta concede (assinatura, teste ou grátis), sem a herança da Família. */
async function resolverPlanoProprio(userId: UserId): Promise<PlanoResolvido> {
  // 0) Self-host/local (AUTH_REQUIRED desligada): a IA gerenciada usa a chave do PRÓPRIO usuário
  //    (o GROQ_API_KEY do .env dele) — não há custo nosso, nada a gatear. Sempre 'selfhost'.
  if (!authRequired()) return { plano: 'selfhost', teste: null, matriz: 'atual' }

  // 0b) Fase 7 — usuário ANÔNIMO do Supabase (JWT com `is_anonymous`): `convidado`, antes de olhar
  //     assinatura (anônimo não assina: o billing responde `exige_conta`). Ver `contextoDeConvidado.ts`.
  if (ehConvidadoNoContexto(userId)) return { plano: 'convidado', teste: null, matriz: 'atual' }

  // 1) Assinatura é a fonte autoritativa do plano PAGO em modo público: concede o plano dela, ou
  //    nada se não concede mais. Lida UMA vez por request (`memoDoRequest`): várias camadas do
  //    mesmo request perguntam o plano, e a mesma linha era lida 3x por STT/MT.
  const sub = await memoDoRequest(userId, 'assinatura', () => subscriptionsRepo.getActive(userId))
  if (sub) {
    /* O NOME ANTIGO É LIDO COMO O ATUAL (matriz v2, ADR 0011): uma linha `pro` que a
       migração 0041 não reescreveu — ou que um processo velho gravou durante o deploy — é
       `premium`, e o assinante antigo não perde o acesso por causa de um nome. */
    const plano = normalizarPlano(sub.plan)
    if (subConcede(sub) && plano && plano !== 'free')
      return { plano, teste: null, matriz: matrizDaLinha(sub.matrizDoPlano) }
    /* Plano fora da matriz degrada para `free` — o seguro — mas agora DEIXA RASTRO. Antes a
       degradação era silenciosa: uma linha corrompida no banco viraria "usuário free" sem que
       ninguém jamais soubesse o porquê. */
    if (!plano) log('warn', { event: 'plano_desconhecido', error: String(sub.plan).slice(0, 40) })
    /* Assinatura que não concede (cancelada, graça expirada, checkout não pago) segue para o teste. */
  }

  // 2) O TESTE DE 3 DIAS (C6): sem assinatura que conceda, o teste ativo concede o plano GRAVADO no início
  //    (`planoDoTesteGravado`: Plus com a v4, Premium antes dela). Vem DEPOIS da assinatura: quem assina
  //    durante o teste passa a ter o plano pago na mesma hora.
  const teste = await memoDoRequest(userId, 'teste_premium', () => testeAtivoDe(userId))
  if (teste)
    return {
      plano: planoDoTesteGravado(teste),
      teste: { terminaEm: teste.terminaEm },
      matriz: matrizDaLinha(teste.matriz),
    }

  // 3) Público sem assinatura nem teste → free. NÃO honramos settings.ui.plan: é gravável pelo
  //    cliente (PUT /api/settings) e concedê-lo seria escalada de privilégio/gasto (OWASP A01). Para
  //    conceder 'premium' sem billing, use a rota admin (semeia subscriptions).
  return { plano: 'free', teste: null, matriz: 'atual' }
}

/**
 * O PERÍODO PAGO EM VIGOR (change `cota-pelo-periodo-pago`): o INÍCIO e o ciclo do período que um PAGAMENTO concedeu
 * — a assinatura concede um plano pago agora e tem a âncora `periodoPagoDesde`, que só a aplicação de um pagamento
 * grava. NÃO deriva do `currentPeriodEnd`: o cancelamento fora dos 7 dias, o estorno e o admin mexem no fim, e a
 * janela da cota andaria junto (cancelar zeraria a cota). `null` para o resto: Grátis, convidado, self-host, teste
 * de 14 dias, plano dado pelo admin e linha paga antes da âncora existir (seguem no mês do calendário).
 */
export async function periodoPagoEmVigor(
  userId: UserId,
): Promise<{ inicio: number; ciclo: 'mensal' | 'anual' } | null> {
  const r = await resolverPlano(userId)
  if (r.teste !== null || !ehPlanoPago(r.plano)) return null
  const sub = await memoDoRequest(userId, 'assinatura', () => subscriptionsRepo.getActive(userId))
  if (!sub || sub.currentPeriodEnd == null || sub.periodoPagoDesde == null || !subConcede(sub)) return null
  return { inicio: sub.periodoPagoDesde, ciclo: sub.ciclo === 'anual' ? 'anual' : 'mensal' }
}

/** O plano EFETIVO do usuário, resolvido no servidor. */
export async function getPlanForUser(userId: UserId): Promise<PlanoEfetivo> {
  return (await resolverPlano(userId)).plano
}

/**
 * Deriva os entitlements de um plano — LENDO A MATRIZ, não um booleano.
 *
 * A versão anterior era `const paid = pro || selfhost` ligando as 4 flags de uma vez. Cada plano
 * declara cada entitlement na matriz — um booleano único não consegue expressar, por exemplo, a
 * nuvem do convidado sem a Tradução Nuance do Premium.
 */
export function getEntitlements(plan: PlanoEfetivo, matriz: VersaoDaMatriz): Entitlements {
  const def = definicaoDoPlano(plan, matriz)
  return { plan, ...def.entitlements }
}

/** As capacidades da matriz que são sim ou não — as que `hasEntitlement` sabe responder. */
type CapacidadeSimOuNao = {
  [K in keyof EntitlementsDoPlano]: EntitlementsDoPlano[K] extends boolean ? K : never
}[keyof EntitlementsDoPlano]

/** Os entitlements EFETIVOS do usuário (plano resolvido no servidor). */
export async function getEntitlementsForUser(userId: UserId): Promise<Entitlements> {
  const r = await resolverPlano(userId)
  return getEntitlements(r.plano, r.matriz)
}

/**
 * Conveniência para o enforcement nos proxies (Fatia 1b): o usuário tem o entitlement `key`?
 * Deriva o plano NO SERVIDOR — o cliente nunca decide. BYOK/local não passam por aqui (só o ramo
 * da chave gerenciada chama esta checagem). Só as capacidades de SIM/NÃO: o nível de voz
 * (`nivelDeVoz`, planos v3) não é uma pergunta de "tem ou não tem".
 */
export async function hasEntitlement(userId: UserId, key: CapacidadeSimOuNao): Promise<boolean> {
  return (await getEntitlementsForUser(userId))[key]
}
