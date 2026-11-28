/**
 * O MODO LEVE TRADUZ SÓ NO APARELHO (openspec `economia-de-uso`, 2.6): `soAparelho: true` tira da cadeia todo motor que mande o
 * texto a terceiro (servidor, MyMemory) e nem tenta a nuvem, mesmo para quem paga (`nuvemPrimeiro`), mesmo na fala do microfone
 * e mesmo com a porta de qualidade ligada (`escalarSeRuim`). Sem motor local, a tradução falha (sem rota) em vez de ir à rede.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/data/api', () => ({ apiFetch: vi.fn() }))

type Binding = { adapterId: string }

const CADEIA_COMPLETA: Binding[] = [
  { adapterId: 'chrome-translator' },
  { adapterId: 'opus-mt-local' },
  { adapterId: 'mymemory' },
  { adapterId: 'server-llm-mt' },
]

async function montar(mt: Binding[] = CADEIA_COMPLETA) {
  const { apiFetch } = await import('../src/data/api')
  const api = apiFetch as unknown as ReturnType<typeof vi.fn>
  api.mockReset()
  api.mockResolvedValue(new Response(JSON.stringify({ text: 'Olá, mundo, pelo servidor' }), { status: 200 }))
  const chamadasDeRede: string[] = []
  vi.stubGlobal('fetch', async (url: unknown) => {
    chamadasDeRede.push(String(url))
    return new Response(
      JSON.stringify({ responseStatus: 200, responseData: { translatedText: 'Olá mundo pela memória' } }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  })
  const { buildGateway } = await import('../src/gateway/index')
  const gw = buildGateway({
    profile: {
      id: 'teste',
      name: 'teste',
      builtin: true,
      economyMode: false,
      budget: { maxCloudRequests: 100, maxTokens: 100_000 },
      bindings: { mt },
    } as never,
    cloudConsent: () => true,
  })
  return { gw, api, chamadasDeRede }
}

function stubTradutorNativo() {
  vi.stubGlobal('self', globalThis)
  vi.stubGlobal('Translator', {
    availability: async () => 'available',
    create: async () => ({ translate: async () => 'nativo: Olá mundo, isto é o que eu estava dizendo' }),
  })
}

const FRASE = 'Hello world, this is what I was saying'

beforeEach(() => {
  vi.resetModules()
  vi.unstubAllGlobals()
})

describe('modo leve: soAparelho', () => {
  it('com o tradutor do aparelho pronto, traduz nele e não chama nenhuma rota de nuvem', async () => {
    stubTradutorNativo()
    const { gw, api, chamadasDeRede } = await montar()
    await gw.mt.prepararNativo([['en', 'pt']])
    const r = await gw.mt.translate(FRASE, 'en', 'pt', {
      falada: true,
      nuvemPrimeiro: true,
      escalarSeRuim: true,
      soAparelho: true,
    })
    expect(r.engine).toBe('chrome-translator')
    expect(r.text).toContain('nativo')
    expect(api).not.toHaveBeenCalled()
    expect(chamadasDeRede).toEqual([])
  })

  it('numa cadeia só de nuvem, falha sem rota em vez de ir à rede', async () => {
    const { gw, api, chamadasDeRede } = await montar([{ adapterId: 'server-llm-mt' }, { adapterId: 'mymemory' }])
    await expect(
      gw.mt.translate(FRASE, 'en', 'pt', { falada: true, nuvemPrimeiro: true, soAparelho: true }),
    ).rejects.toThrow()
    expect(api).not.toHaveBeenCalled()
    expect(chamadasDeRede).toEqual([])
  })

  it('o contrário prova o teste: sem `soAparelho`, a mesma fala de quem paga vai ao servidor', async () => {
    const { gw, api } = await montar()
    const r = await gw.mt.translate(FRASE, 'en', 'pt', { falada: true, nuvemPrimeiro: true })
    expect(api).toHaveBeenCalled()
    expect(r.text).toContain('servidor')
  })
})
