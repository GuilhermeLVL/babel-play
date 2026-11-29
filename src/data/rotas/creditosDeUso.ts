/**
 * CRÉDITOS DE USO: as chamadas do cliente (`server/routes/creditosDeUso.ts`, openspec `economia-de-uso`, fase 3). Tudo atrás da
 * flag `creditos_de_uso`: desligada, o servidor responde 404 e a tela não aparece; perfil protegido recebe 403 e também não vê.
 * O crédito só entra pelo webhook do Asaas depois do pagamento; `comprar` só devolve o link.
 */
import { apiFetch, lerErro } from '../funil'
import type { Falha } from './idade'

export interface PacoteDeUsoDaTela {
  sku: string
  creditos: number
  precoCentavos: number
}

export interface ResumoDosCreditosDeUso {
  pacotes: PacoteDeUsoDaTela[]
  saldo: { total: number; comprado: number; mesada: number }
  /** A permissão de gasto automático: `null` = nunca perguntada. */
  permite: boolean | null
  estornaveis: Array<{ pedidoId: string; creditos: number; valorCentavos: number; ateEm: number }>
  extrato: Array<{ tipo: string; origem: string; creditos: number; nivel: string | null; em: number }>
  vendaAberta: boolean
}

async function falha(r: Response): Promise<Falha> {
  const e = await lerErro(r)
  return { ok: false, status: e.status, error: e.error, code: e.code }
}
const semRede = (): Falha => ({ ok: false, status: 0, error: 'não consegui falar com o servidor' })
const JSON_HEADERS = { 'Content-Type': 'application/json' }

export async function lerCreditosDeUso(): Promise<({ ok: true } & ResumoDosCreditosDeUso) | Falha> {
  try {
    const r = await apiFetch('/api/billing/uso-creditos')
    if (!r.ok) return await falha(r)
    return { ok: true, ...((await r.json()) as ResumoDosCreditosDeUso) }
  } catch {
    return semRede()
  }
}

export async function comprarCreditosDeUso(dados: {
  sku: string
  forma: 'pix' | 'cartao'
  nome: string
  cpfCnpj: string
}): Promise<{ ok: true; linkDePagamento: string | null } | Falha> {
  try {
    const r = await apiFetch('/api/billing/uso-creditos/comprar', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(dados),
    })
    if (!r.ok) return await falha(r)
    const j = (await r.json()) as { linkDePagamento?: string | null }
    return { ok: true, linkDePagamento: j.linkDePagamento ?? null }
  } catch {
    return semRede()
  }
}

export async function estornarCreditosDeUso(
  pedidoId: string,
): Promise<{ ok: true; creditos: number; valorCentavos: number } | Falha> {
  try {
    const r = await apiFetch('/api/billing/uso-creditos/estornar', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ pedidoId }),
    })
    if (!r.ok) return await falha(r)
    const j = (await r.json()) as { creditos: number; valorCentavos: number }
    return { ok: true, creditos: j.creditos, valorCentavos: j.valorCentavos }
  } catch {
    return semRede()
  }
}
