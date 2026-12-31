// @vitest-environment jsdom
/**
 * A LEGENDA ANTECIPADA: o ritmo sai do aparelho medido; o texto do fim da fala vai à tela antes de o silêncio a fechar; o final aproveita a
 * tradução que já começou; e nada disso acontece com a flag desligada.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  criarMedidaRecente,
  deveCortar,
  ritmoDosParciais,
  silencioParaAntecipar,
} from '../src/core/legendas/antecipacao'
import { EspelhoDoVad } from '../src/gateway/capture/espelhoDoVad'

const DE_SEMPRE = { intervaloMs: 2000, porFala: 3 }

describe('o ritmo sai do aparelho', () => {
  it('aparelho rápido tenta com 300 ms de silêncio; lento ou ainda sem medida, com 450', () => {
    expect(silencioParaAntecipar(300)).toBe(300)
    expect(silencioParaAntecipar(900)).toBe(450)
    expect(silencioParaAntecipar(null)).toBe(450)
  })
  it('o decode dos parciais ocupa no máximo 25% com folga de núcleos, 12% sem', () => {
    expect(ritmoDosParciais(150, 12, DE_SEMPRE)).toEqual({ intervaloMs: 900, porFala: 7 })
    expect(ritmoDosParciais(300, 12, DE_SEMPRE)).toEqual({ intervaloMs: 1200, porFala: 5 })
    expect(ritmoDosParciais(300, 4, DE_SEMPRE)).toEqual(DE_SEMPRE)
    expect(ritmoDosParciais(900, 12, DE_SEMPRE)).toEqual(DE_SEMPRE)
    expect(ritmoDosParciais(null, 12, DE_SEMPRE)).toEqual(DE_SEMPRE)
  })
  it('a medida é a mediana das últimas, e uma só não vale', () => {
    const m = criarMedidaRecente(3)
    m.registrar(100)
    expect(m.mediana()).toBeNull()
    for (const v of [5000, 120, 110, 130]) m.registrar(v)
    expect(m.mediana()).toBe(120)
  })
  it('a fala comprida é cortada no respiro, ou no limite', () => {
    const base = { tetoMs: 6000, naRespiracao: true }
    expect(deveCortar({ ...base, decorridoMs: 5900, silencioMs: 300 })).toBe(false)
    expect(deveCortar({ ...base, decorridoMs: 6500, silencioMs: 0 })).toBe(false)
    expect(deveCortar({ ...base, decorridoMs: 6500, silencioMs: 192 })).toBe(true)
    expect(deveCortar({ ...base, decorridoMs: 9600, silencioMs: 0 })).toBe(true)
    expect(deveCortar({ ...base, decorridoMs: 6000, silencioMs: 0, naRespiracao: false })).toBe(true)
  })
  it('o espelho do VAD lê o silêncio na hora, e especula uma vez por pausa', () => {
    let esperar = 450
    const e = new EspelhoDoVad({
      positiveSpeechThreshold: 0.5,
      negativeSpeechThreshold: 0.35,
      redemptionMs: 800,
      preSpeechPadMs: 300,
      especulativoMs: () => esperar,
    })
    const q = (p: number) => e.quadro(p, new Float32Array(1536))
    q(0.9)
    esperar = 300
    expect([q(0), q(0), q(0), q(0)]).toEqual([null, null, 'especular', null])
    expect(q(0.9)).toBe('cancelar')
  })
})

const ligada = vi.hoisted(() => ({ valor: true }))
vi.mock('../src/lib/flags', async (original) => ({
  ...(await original<typeof import('../src/lib/flags')>()),
  flagLigada: (f: string) => f === 'legenda_antecipada' && ligada.valor,
}))
vi.mock('../src/data/api', () => ({ apiFetch: vi.fn(async () => ({ ok: false })) }))
vi.mock('../src/lib/speakerId', () => ({ embedUtterance: vi.fn(async () => null) }))
vi.mock('../src/lib/tts', () => ({ isTtsActive: () => false }))
/* Plano grátis: quem paga recebe a tradução da nuvem no final, e a adiantada fica só na tela. */
vi.mock('../src/lib/entitlements', async (original) => {
  const m = await original<typeof import('../src/lib/entitlements')>()
  return { ...m, getEntitlements: () => ({ ...m.getEntitlements(), managedCloudLlm: false, managedCloudStt: false }) }
})
vi.mock('../src/lib/dispositivo/perfil', async (original) => {
  const m = await original<typeof import('../src/lib/dispositivo/perfil')>()
  return {
    ...m,
    perfilDoDispositivo: () => {
      const p = m.perfilDoDispositivo()
      return { ...p, leve: false, sinais: { ...p.sinais, isolado: true, nucleos: 12 } }
    },
  }
})

import { setterNoQuadro } from '../src/lib/captura/agendarNoQuadro'
import { criarTraducaoDaFala } from '../src/lib/captura/traducaoDaFala'
import { OrdemDasTraducoes } from '../src/lib/ordemDaTraducao'

beforeEach(() => {
  ligada.valor = true
})

describe('a tradução adiantada', () => {
  const ref = <T>(current: T) => ({ current })
  const montar = (translate: ReturnType<typeof vi.fn>) => {
    let falas = [{ id: 's1', originalText: 'Hello there.', translatedText: '…', isPartial: true }] as never[]
    const set = (a: unknown) =>
      void (falas = typeof a === 'function' ? (a as (p: never[]) => never[])(falas) : (a as never[]))
    const m = criarTraducaoDaFala({
      gateway: { mt: { translate } },
      ordemMtRef: ref(new OrdemDasTraducoes()),
      sourceLangRef: ref('pt-BR'),
      targetLangRef: ref('en-US'),
      idiomaObservadoRef: ref('en'),
      perfilIdiomaRef: ref({ observado: () => '', ler: () => ({ confianca: 1 }) }),
      speechSegmentsRef: ref([]),
      translationCacheRef: ref(new Map()),
      mtFailNotifiedRef: ref(false),
      altTargetNotifiedRef: ref(false),
      degradacaoAvisadaRef: ref(false),
      memoriaPersistente: null,
      setSpeechSegments: set,
      setFeedbackMsg: vi.fn(),
      clog: vi.fn(),
    } as never)
    return { ...m, lida: () => (falas[0] as { translatedText: string }).translatedText }
  }
  const adiantar = { descartarSeOcupado: true, antecipada: true }

  it('o final do mesmo texto espera a que está em voo: uma tradução só', async () => {
    let soltar!: (v: object) => void
    const translate = vi.fn(() => new Promise((ok) => (soltar = ok)))
    const t = montar(translate)
    void t.translateSegment('s1', 'Hello there.', 'en', 'pt', adiantar)
    const final = t.translateSegment('s1', 'Hello there.', 'en', 'pt')
    soltar({ text: 'olá', engine: 'opus-mt-local' })
    await final
    expect(translate).toHaveBeenCalledTimes(1)
    expect(t.lida()).toBe('Olá')
  })
  it('a adiantada falhou: o final traduz como sempre', async () => {
    const translate = vi
      .fn()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValueOnce({ text: 'olá', engine: 'opus-mt-local' })
    const t = montar(translate)
    await t.translateSegment('s1', 'Hello there.', 'en', 'pt', adiantar)
    await t.translateSegment('s1', 'Hello there.', 'en', 'pt')
    expect(translate).toHaveBeenCalledTimes(2)
    expect(t.lida()).toBe('Olá')
  })
  it('o final saiu outro: a adiantada não serve', async () => {
    const translate = vi.fn(async (x: string) => ({ text: x.toLowerCase(), engine: 'opus-mt-local' }))
    const t = montar(translate)
    await t.translateSegment('s1', 'Hello there.', 'en', 'pt', adiantar)
    await t.translateSegment('s1', 'Hello there, Bob.', 'en', 'pt')
    expect(translate).toHaveBeenCalledTimes(2)
    expect(t.lida()).toBe('Hello there, bob.')
  })
})

describe('com a aba escondida', () => {
  it('a legenda não espera o quadro nem o relógio da página', async () => {
    const escondida = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    const relogio = vi.spyOn(globalThis, 'setTimeout')
    let v = 0
    const s = setterNoQuadro<number>((a) => void (v = typeof a === 'function' ? a(v) : a))
    s((x) => x + 1)
    s((x) => x + 1)
    expect(relogio).not.toHaveBeenCalled()
    relogio.mockRestore()
    await new Promise((ok) => setTimeout(ok, 20))
    expect(v).toBe(2)
    escondida.mockRestore()
  })
})
