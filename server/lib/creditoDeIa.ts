/**
 * O CRÉDITO DO OPENROUTER — a conta é pré-paga e ninguém a recarrega a partir das assinaturas: o assinante paga no Asaas,
 * a IA gasta no OpenRouter. O orçamento (`orcamentoDeIa.ts`) segura o GASTO; aqui se vigia o SALDO, de dois lados:
 *
 *  - `checarCreditoDeIa`: de hora em hora, pelo vigia (`saudeDoNegocio.ts`), lê `GET /api/v1/key`. A chave de inferência só
 *    enxerga o PRÓPRIO limite (`limit_remaining`); o saldo da conta pede uma chave de administração, que o servidor não tem
 *    e não deve ter. Por isso o limite da chave tem de ser igual ou menor que o crédito carregado;
 *  - `avisarCreditoEsgotado`: na chamada real, o 402 do provedor vira `error` (chega ao Sentry), no máximo um por hora.
 *
 * Nenhum valor de chave sai daqui: nem no detalhe, nem no log.
 */
import { ehBaseDoOpenRouter } from '../ai/parametrosDoProvedor'
import { BASE_OPENROUTER, registroAtivo } from '../ai/registroDeProvedores'
import { log } from './logger'

/** Abaixo disto o vigia fica vermelho: alguns dias de folga para recarregar numa base pequena. */
export const CREDITO_MINIMO_USD = 5

const HORA = 3_600_000

export interface ChecagemDeCredito {
  nome: 'credito_ia'
  ok: boolean
  detalhe: string
}

/** O veredicto a partir da resposta do provedor (pura). `restante` nulo = a chave não tem limite próprio. */
export function avaliarCredito(status: number, restante: number | null): ChecagemDeCredito {
  const nome = 'credito_ia' as const
  if (status === 401 || status === 403)
    return { nome, ok: false, detalhe: `o OpenRouter recusou a chave (HTTP ${status}): troque a chave no servidor` }
  if (status === 402) return { nome, ok: false, detalhe: 'o crédito do OpenRouter acabou: recarregue a conta' }
  if (status !== 200) return { nome, ok: true, detalhe: `o OpenRouter não respondeu ao vigia (HTTP ${status})` }
  if (restante === null)
    return { nome, ok: true, detalhe: 'a chave do OpenRouter não tem limite próprio: confira o saldo no painel' }
  const valor = restante.toFixed(2)
  return restante < CREDITO_MINIMO_USD
    ? {
        nome,
        ok: false,
        detalhe: `restam US$ ${valor} na chave do OpenRouter (mínimo US$ ${CREDITO_MINIMO_USD}): recarregue`,
      }
    : {
        nome,
        ok: true,
        detalhe: `restam US$ ${valor} no limite da chave do OpenRouter (o saldo da conta pode ser menor)`,
      }
}

/** A chave do OpenRouter que o registro ativo usa, ou `null` quando a IA não passa por ele. */
function chaveDoOpenRouter(env: NodeJS.ProcessEnv): string | null {
  const p = registroAtivo(env).provedores.find((x) => x.base && ehBaseDoOpenRouter(x.base))
  return (p && env[p.chave]?.trim()) || null
}

export async function checarCreditoDeIa(
  env: NodeJS.ProcessEnv = process.env,
  buscar: typeof fetch = fetch,
): Promise<ChecagemDeCredito> {
  const chave = chaveDoOpenRouter(env)
  if (!chave) return { nome: 'credito_ia', ok: true, detalhe: 'a IA de nuvem não usa o OpenRouter aqui' }
  try {
    const r = await buscar(`${BASE_OPENROUTER}/key`, {
      headers: { authorization: `Bearer ${chave}` },
      signal: AbortSignal.timeout(8_000),
    })
    const corpo = (await r.json().catch(() => null)) as { data?: { limit_remaining?: unknown } } | null
    const restante = corpo?.data?.limit_remaining
    return avaliarCredito(r.status, typeof restante === 'number' && Number.isFinite(restante) ? restante : null)
  } catch {
    /* Rede fora não é crédito no fim: verde, dizendo que não deu para conferir (a próxima hora tenta de novo). */
    return avaliarCredito(0, null)
  }
}

let ultimoAviso = 0

/** O 402 do PROVEDOR numa chamada real: a conta dele está sem saldo. Um `error` por hora por instância. */
export function avisarCreditoEsgotado(provedor: string, status: number | undefined, agora = Date.now()): boolean {
  if (status !== 402 || agora - ultimoAviso < HORA) return false
  ultimoAviso = agora
  log('error', {
    event: 'ia_credito_esgotado',
    provider: provedor,
    status,
    error: 'o provedor de IA recusou por falta de saldo',
  })
  return true
}
