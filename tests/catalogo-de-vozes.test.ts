/**
 * O CATÁLOGO DE VOZES DO SERVIDOR e a rota `GET /api/ai/vozes` (openspec `interprete-vozes-por-falante`, 1.1 e 1.2).
 * Nada sai da máquina: as pernas de voz são simuladas e nenhuma chamada paga acontece.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { catalogoDeVozes, generoDaVoz, MODELOS_FORA_DO_CATALOGO } from '../server/ai/catalogoDeVozes'
import { MODELOS_DE_VOZ } from '../server/ai/provedoresDeVoz'

const mocks = vi.hoisted(() => ({
  flag: true,
  plano: 'plus' as string,
  vozNatural: true,
  teste: null as null | object,
  nivel: 'aparelho' as string,
  pernas: [] as Array<{ model: string }>,
  erroDePlano: false,
}))

vi.mock('../server/lib/flags', () => ({ flagLigada: async () => mocks.flag }))
vi.mock('../server/lib/entitlements', () => ({
  resolverPlano: async () => {
    if (mocks.erroDePlano) throw new Error('banco fora')
    return { plano: mocks.plano, teste: mocks.teste, matriz: null }
  },
  getEntitlements: () => ({ plan: mocks.plano, vozNatural: mocks.vozNatural, nivelDeVoz: mocks.nivel }),
}))
vi.mock('../server/ai/provedoresDeVoz', async (original) => {
  const real = await original<typeof import('../server/ai/provedoresDeVoz')>()
  return { ...real, pernasDeVoz: () => mocks.pernas }
})

const { listarVozes } = await import('../server/ai/rotaDeVozes')

function res() {
  const r: any = { statusCode: 200, body: undefined, headers: {} as Record<string, string> }
  r.status = (c: number) => ((r.statusCode = c), r)
  r.json = (b: unknown) => ((r.body = b), r)
  r.setHeader = (k: string, v: string) => ((r.headers[k] = v), r)
  return r
}
const pedir = async (query: Record<string, unknown>) => {
  const r = res()
  await listarVozes({ query, userId: 'u1' } as any, r)
  return r
}

describe('contrato do catálogo: nenhuma voz exposta sem gênero conferido', () => {
  it('toda voz dos modelos do catálogo de voz tem gênero (ou o modelo está fora, com motivo)', () => {
    for (const [modelo, m] of Object.entries(MODELOS_DE_VOZ)) {
      if (modelo in MODELOS_FORA_DO_CATALOGO) continue
      const ids = [...m.vozes, ...Object.values(m.vozesPorIdioma ?? {}).flat()]
      for (const id of ids) expect(generoDaVoz(modelo, id), `${modelo}/${id}`).not.toBeNull()
    }
  })

  it('o MAI-Voice (gênero não conferido) não é exposto, nem com chave', () => {
    const r = catalogoDeVozes([{ model: 'microsoft/mai-voice-2.1-flash' }], 'pt')
    expect(r.vozes).toEqual([])
    expect(r.selecionavel).toBe(false)
  })

  it('o Chatterbox não tem voz selecionável: o catálogo diz isso', () => {
    const r = catalogoDeVozes([{ model: 'ResembleAI/chatterbox-multilingual' }], 'pt')
    expect(r).toMatchObject({ selecionavel: false, vozes: [], motorPadrao: 'ResembleAI/chatterbox-multilingual' })
  })
})

describe('catalogoDeVozes', () => {
  it('Qwen3-TTS: as nove vozes, com gênero, para um idioma que o modelo fala', () => {
    const r = catalogoDeVozes([{ model: 'Qwen/Qwen3-TTS' }], 'pt-BR')
    expect(r.idioma).toBe('pt')
    expect(r.vozes).toHaveLength(9)
    expect(r.vozes.find((v) => v.id === 'Vivian')).toMatchObject({ genero: 'feminina', nome: 'Vivian', idioma: 'pt' })
    expect(r.vozes.find((v) => v.id === 'Uncle_Fu')).toMatchObject({ genero: 'masculina', nome: 'Uncle Fu' })
  })

  it('idioma que o modelo não fala: nenhuma voz dele', () => {
    expect(catalogoDeVozes([{ model: 'Qwen/Qwen3-TTS' }], 'ar').vozes).toEqual([])
  })

  it('Kokoro: só as vozes do idioma, com o gênero da segunda letra', () => {
    const r = catalogoDeVozes([{ model: 'hexgrad/kokoro-82m' }], 'pt')
    expect(r.vozes.map((v) => [v.id, v.genero])).toEqual([
      ['pf_dora', 'feminina'],
      ['pm_alex', 'masculina'],
    ])
  })

  it('a mesma voz em duas pernas aparece uma vez por motor, na ordem da cascata', () => {
    const r = catalogoDeVozes([{ model: 'chirp3-hd' }, { model: 'chirp3-hd' }, { model: 'Qwen/Qwen3-TTS' }], 'en')
    expect(r.vozes.filter((v) => v.motor === 'chirp3-hd')).toHaveLength(6)
    expect(r.motorPadrao).toBe('chirp3-hd')
  })
})

describe('GET /api/ai/vozes', () => {
  beforeEach(() => {
    mocks.flag = true
    mocks.plano = 'plus'
    mocks.vozNatural = true
    mocks.teste = null
    mocks.nivel = 'basica'
    mocks.pernas = [{ model: 'Qwen/Qwen3-TTS' }]
    mocks.erroDePlano = false
  })

  it('flag desligada: 404 recurso_indisponivel, sem ler plano nem provedor', async () => {
    mocks.flag = false
    const r = await pedir({ idioma: 'pt' })
    expect(r.statusCode).toBe(404)
    expect(JSON.stringify(r.body)).toContain('recurso_indisponivel')
  })

  it.each([{}, { idioma: '' }, { idioma: 'português' }, { idioma: 'pt', extra: '1' }, { idioma: ['pt', 'en'] }])(
    'consulta inválida %j: 400',
    async (q) => {
      expect((await pedir(q)).statusCode).toBe(400)
    },
  )

  it('plano pago com a voz natural e a flag: 200 com o catálogo e nuvem true', async () => {
    const r = await pedir({ idioma: 'en-US' })
    expect(r.statusCode).toBe(200)
    expect(r.body).toMatchObject({ idioma: 'en', nuvem: true, selecionavel: true })
    expect(r.body.vozes.length).toBe(9)
    expect(r.headers['Cache-Control']).toMatch(/^private/)
  })

  it('o teste de 3 dias e o Grátis não têm a voz da nuvem: 200, lista vazia, nuvem false', async () => {
    mocks.teste = {}
    const r = await pedir({ idioma: 'en' })
    expect(r.statusCode).toBe(200)
    expect(r.body).toMatchObject({ nuvem: false, vozes: [], selecionavel: false })
    mocks.teste = null
    mocks.plano = 'free'
    mocks.vozNatural = false
    expect((await pedir({ idioma: 'en' })).body).toMatchObject({ nuvem: false, vozes: [] })
  })

  it('o plano que não consegue ser lido: 502, nunca um catálogo adivinhado', async () => {
    mocks.erroDePlano = true
    expect((await pedir({ idioma: 'en' })).statusCode).toBe(502)
  })

  it('o catálogo nunca traz campo de clonagem', async () => {
    const r = await pedir({ idioma: 'en' })
    const texto = JSON.stringify(r.body).toLowerCase()
    for (const proibido of ['audio_prompt', 'reference', 'clone', 'speaker_wav']) expect(texto).not.toContain(proibido)
  })
})
