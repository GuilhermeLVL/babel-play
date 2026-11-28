/**
 * A FAMÍLIA — as chamadas do responsável e do aparelho do menor (`server/routes/responsavel.ts`, openspec `economia-de-uso`,
 * D6/2.10). Tudo atrás da flag `venda_familia`: desligada, o servidor responde 404 `familia_indisponivel` e a tela some.
 * O erro volta com o `code` do servidor (`sem_plano_familia`, `grupo_cheio`, `so_responsavel_adulto`, `fora_da_familia`...).
 */
import type { ResumoSemanal } from '../../core/familia/familia'
import { apiFetch, lerErro } from '../funil'
import type { Falha } from './idade'

export interface MenorDoGrupo {
  menorId: string
  nome: string | null
  tetoNuvemMin: number
  nuvemHojeMin: number
  nuvemRestanteHojeMin: number
}

export interface FamiliaDoResponsavel {
  maxPessoas: number
  tetoPadraoMin: number
  tetoMaximoMin: number
  vagas: number
  menores: MenorDoGrupo[]
}

async function falha(r: Response): Promise<Falha> {
  const e = await lerErro(r)
  return { ok: false, status: e.status, error: e.error, code: e.code }
}
const semRede = (): Falha => ({ ok: false, status: 0, error: 'não consegui falar com o servidor' })

const JSON_HEADERS = { 'Content-Type': 'application/json' }

export async function lerFamilia(): Promise<({ ok: true } & FamiliaDoResponsavel) | Falha> {
  try {
    const r = await apiFetch('/api/responsavel/familia')
    if (!r.ok) return falha(r)
    return { ok: true, ...((await r.json()) as FamiliaDoResponsavel) }
  } catch {
    return semRede()
  }
}

type ComMenores = { ok: true; menores: MenorDoGrupo[] } | Falha

async function comMenores(r: Response): Promise<ComMenores> {
  if (!r.ok) return falha(r)
  const { menores } = (await r.json()) as { menores: MenorDoGrupo[] }
  return { ok: true, menores }
}

export async function incluirMenor(menorId: string, tetoNuvemMin?: number): Promise<ComMenores> {
  try {
    return await comMenores(
      await apiFetch('/api/responsavel/familia/menores', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(tetoNuvemMin === undefined ? { menorId } : { menorId, tetoNuvemMin }),
      }),
    )
  } catch {
    return semRede()
  }
}

export async function mudarTetoDoMenor(menorId: string, tetoNuvemMin: number): Promise<ComMenores> {
  try {
    return await comMenores(
      await apiFetch(`/api/responsavel/familia/menores/${encodeURIComponent(menorId)}`, {
        method: 'PATCH',
        headers: JSON_HEADERS,
        body: JSON.stringify({ tetoNuvemMin }),
      }),
    )
  } catch {
    return semRede()
  }
}

export async function tirarDaFamilia(menorId: string): Promise<ComMenores> {
  try {
    return await comMenores(
      await apiFetch(`/api/responsavel/familia/menores/${encodeURIComponent(menorId)}`, { method: 'DELETE' }),
    )
  } catch {
    return semRede()
  }
}

export async function lerResumoSemanal(): Promise<({ ok: true } & ResumoSemanal) | Falha> {
  try {
    const r = await apiFetch('/api/responsavel/familia/resumo-semanal')
    if (!r.ok) return falha(r)
    return { ok: true, ...((await r.json()) as ResumoSemanal) }
  } catch {
    return semRede()
  }
}

/** Apaga tudo do menor com um toque (a tela pede a confirmação antes de chamar). */
export async function apagarTudoDoMenor(menorId: string): Promise<ComMenores> {
  try {
    return await comMenores(
      await apiFetch(`/api/responsavel/familia/menores/${encodeURIComponent(menorId)}/apagar`, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ confirmar: true }),
      }),
    )
  } catch {
    return semRede()
  }
}

/** O aparelho do menor relata as três contagens de um dia (só números e a data). 204 mesmo fora de um grupo. */
export async function relatarDiaDaFamilia(relato: {
  dia: string
  aoVivoMin: number
  revisoes: number
  metas: number
}): Promise<boolean> {
  try {
    const r = await apiFetch('/api/responsavel/familia/relato-do-dia', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(relato),
    })
    return r.ok
  } catch {
    return false
  }
}

export interface MenorVinculado {
  menorId: string
  nome: string | null
}

/** Os menores vinculados a mim (o vínculo já aceito), para escolher quem entra no grupo. */
export async function lerVinculados(): Promise<{ ok: true; vinculados: MenorVinculado[] } | Falha> {
  try {
    const r = await apiFetch('/api/responsavel/vinculados')
    if (!r.ok) return falha(r)
    const { vinculados } = (await r.json()) as { vinculados: MenorVinculado[] }
    return { ok: true, vinculados }
  } catch {
    return semRede()
  }
}
