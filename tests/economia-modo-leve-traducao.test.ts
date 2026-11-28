/**
 * O MODO LEVE NA LEGENDA (openspec `economia-de-uso`, 2.6): depois do teto do dia, a fala que NASCE não é traduzida sozinha (fica
 * "sob demanda", revelável), e o toque faz UMA tradução SÓ NO APARELHO (`soAparelho`, nenhuma rota de nuvem), mesmo para quem tem
 * o plano de nuvem. A fala que já existia no instante do teto termina traduzida como sempre (a troca é entre falas). Sem a
 * dependência `modoLeveDaFala` nada muda.
 */
import { describe, expect, it, vi } from 'vitest'

vi.mock('../src/lib/entitlements', () => ({ getEntitlements: () => ({ managedCloudLlm: true }) }))

import { falaEmModoLeve } from '../src/core/economia/minutosAoVivo'
import type { GatewayDaCaptura, SpeechSegment } from '../src/lib/captura/tiposDaFala'
import { criarTraducaoDaFala } from '../src/lib/captura/traducaoDaFala'
import type { PedidoSobDemanda } from '../src/lib/captura/traducaoSobDemanda'
import { OrdemDasTraducoes } from '../src/lib/ordemDaTraducao'
import { PerfilAdaptativoDeIdioma } from '../src/lib/perfilDeIdioma'

const ref = <T>(current: T) => ({ current })
const esperar = () => new Promise((r) => setTimeout(r, 0))

type OpcoesDoGateway = { soAparelho?: boolean; nuvemPrimeiro?: boolean; escalarSeRuim?: boolean; parcial?: boolean }

function montar(modoLeve: boolean, congeladas: ReadonlySet<string> | null = null) {
  const novo = (id: string): SpeechSegment => ({
    id,
    speakerId: 'sys',
    source: 'system',
    timestamp: '0:00',
    originalText: 'x',
    translatedText: '…',
    words: [],
  })
  let segs: SpeechSegment[] = [novo('antes'), novo('depois')]
  const translate = vi.fn(async (texto: string, _o: string | null, _t: string, _opts: OpcoesDoGateway) => ({
    text: `[mt] ${texto}`,
    engine: 'opus-mt-local',
  }))
  const pedidos = new Map<string, PedidoSobDemanda>()
  const { translateSegment, revelarTraducao } = criarTraducaoDaFala({
    gateway: { mt: { translate } } as unknown as GatewayDaCaptura,
    ordemMtRef: ref(new OrdemDasTraducoes()),
    sourceLangRef: ref('en'),
    targetLangRef: ref('pt'),
    idiomaObservadoRef: ref('en'),
    perfilIdiomaRef: ref(new PerfilAdaptativoDeIdioma()),
    speechSegmentsRef: {
      get current() {
        return segs
      },
    },
    translationCacheRef: ref(new Map<string, string>()),
    mtFailNotifiedRef: ref(false),
    altTargetNotifiedRef: ref(false),
    degradacaoAvisadaRef: ref(false),
    setSpeechSegments: (u) => {
      segs = typeof u === 'function' ? u(segs) : u
    },
    setFeedbackMsg: () => {},
    memoriaPersistente: null,
    modoDeTraducaoRef: ref('sempre' as const),
    pedidosSobDemandaRef: ref(pedidos),
    modoLeveDaFala: (id) => falaEmModoLeve(modoLeve, congeladas, id),
  })
  return { translateSegment, revelarTraducao, translate, seg: (id: string) => segs.find((s) => s.id === id)! }
}

describe('modo leve ligado', () => {
  it('a fala nova não é traduzida sozinha: fica sob demanda, e nenhuma rota é chamada', async () => {
    const m = montar(true)
    m.translateSegment('depois', 'I would like a cup of coffee', 'en', 'pt', { falada: true })
    await esperar()
    expect(m.translate).not.toHaveBeenCalled()
    expect(m.seg('depois').traducaoSobDemanda).toBe(true)
    expect(m.seg('depois').translatedText).toBe('')
  })

  it('o toque faz UMA tradução, só no aparelho: sem nuvem, sem porta de qualidade, mesmo para quem tem o plano', async () => {
    const m = montar(true)
    m.translateSegment('depois', 'I would like a cup of coffee', 'en', 'pt', { falada: true })
    await esperar()
    m.revelarTraducao('depois')
    await esperar()
    expect(m.translate).toHaveBeenCalledTimes(1)
    const opts = m.translate.mock.calls[0][3]
    expect(opts.soAparelho).toBe(true)
    expect(opts.escalarSeRuim).toBe(false)
    expect(m.seg('depois').translatedText).toBe('[mt] I would like a cup of coffee')
  })

  it('a fala que já existia no instante do teto termina traduzida como sempre (a troca é entre falas)', async () => {
    const m = montar(true, new Set(['antes']))
    m.translateSegment('antes', 'Where is the train station', 'en', 'pt', { falada: true })
    await esperar()
    expect(m.translate).toHaveBeenCalledTimes(1)
    const opts = m.translate.mock.calls[0][3]
    expect(opts.soAparelho).toBe(false)
    expect(m.seg('antes').translatedText).toBe('[mt] Where is the train station')
    // e a próxima já sai no modo leve
    m.translateSegment('depois', 'Another sentence here', 'en', 'pt', { falada: true })
    await esperar()
    expect(m.translate).toHaveBeenCalledTimes(1)
    expect(m.seg('depois').traducaoSobDemanda).toBe(true)
  })

  it('o parcial da fala nova também não é traduzido (só o toque no final)', async () => {
    const m = montar(true)
    m.translateSegment('depois', 'I would like', 'en', 'pt', { falada: true, descartarSeOcupado: true })
    await esperar()
    expect(m.translate).not.toHaveBeenCalled()
  })
})

describe('modo leve desligado: nada muda', () => {
  it('a fala final vai à tradução de sempre, sem `soAparelho`, e o plano de nuvem segue valendo', async () => {
    const m = montar(false)
    m.translateSegment('depois', 'I would like a cup of coffee', 'en', 'pt', { falada: true })
    await esperar()
    expect(m.translate).toHaveBeenCalledTimes(1)
    const opts = m.translate.mock.calls[0][3]
    expect(opts.soAparelho).toBe(false)
    expect(opts.nuvemPrimeiro).toBe(true)
  })
})
