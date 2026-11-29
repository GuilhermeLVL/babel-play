/**
 * A voz por falante ligada ao controle do intérprete e à voz da nuvem (openspec `interprete-vozes-por-falante`, 2.2, 3.3):
 * o id da voz do falante vai no item da fila e no pedido ao servidor; o medidor recebe o PCM só de quem precisa; com a flag
 * desligada nada muda. Sem rede: o servidor e o motor são falsos.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ligarAvatarAFala } from '../src/lib/avatar/fala'
import { criarControleDoInterprete } from '../src/lib/captura/controleDoInterprete'
import type { SpeakOptions, TtsEngine } from '../src/lib/tts'
import { criarVozDaNuvem } from '../src/lib/voz/vozDaNuvem'
import { criarVozesDoInterprete } from '../src/lib/voz/vozesDoInterprete'

const TAXA = 16000

/** "Vogal" sintética de F0 conhecido. */
function voz(f0: number, segundos: number): Float32Array {
  const out = new Float32Array(Math.round(segundos * TAXA))
  for (let i = 0; i < out.length; i++) {
    let s = 0
    for (let h = 1; h <= 4; h++) s += Math.sin((2 * Math.PI * f0 * h * i) / TAXA) / h
    out[i] = 0.2 * s
  }
  return out
}

const CATALOGO = {
  idioma: 'en',
  selecionavel: true,
  nuvem: true,
  vozes: [
    { id: 'Vivian', nome: 'Vivian', genero: 'feminina' as const, idioma: 'en', motor: 'Qwen/Qwen3-TTS' },
    { id: 'Ryan', nome: 'Ryan', genero: 'masculina' as const, idioma: 'en', motor: 'Qwen/Qwen3-TTS' },
  ],
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const traduzida = (segId: string, traducao: string) => ({
  segId,
  original: 'x',
  resultado: 'traduzida' as const,
  traducao,
  de: 'pt',
  para: 'en',
  aproximada: false,
  falada: true,
})

function montar(ativo: boolean) {
  const falas: Array<{ texto: string; opts: SpeakOptions }> = []
  const motor: TtsEngine = {
    speak(texto, opts) {
      falas.push({ texto, opts: opts! })
      opts?.onStart?.()
      opts?.onEnd?.()
    },
    cancel: vi.fn(),
    isSpeaking: () => false,
  }
  const buscar = vi.fn(async () => CATALOGO)
  const vozes = criarVozesDoInterprete({ buscar, ativo: () => ativo })
  const controle = criarControleDoInterprete({
    idiomas: () => ({ meu: 'pt-BR', outro: 'en-US' }),
    microfone: { abrir: vi.fn(), fechar: vi.fn() },
    motor: () => motor,
    nomeDoMotor: () => 'voz-da-nuvem',
    agora: () => 1000,
    vozDoFalante: (lado, idioma) => vozes.idDaVoz(lado, idioma),
    medidorDeFalante: vozes.medidor,
  })
  return { controle, vozes, falas, buscar }
}

describe('voz por falante no controle', () => {
  it('estima o tom da fala de cada lado, fixa a voz e a manda no item da fila', async () => {
    const { controle, vozes, falas } = montar(true)
    await vozes.precarregar(['pt-BR', 'en-US'])
    expect(controle.precisaMedirFalante('meu')).toBe(true)
    controle.medirFalante('meu', voz(220, 3), TAXA)
    expect(controle.precisaMedirFalante('meu')).toBe(false)
    expect(controle.precisaMedirFalante('outro')).toBe(true)

    controle.tocar('meu')
    controle.aoFimDaFala({ segId: 's1', source: 'mic', lado: 'meu' })
    controle.aoTraduzirFinal(traduzida('s1', 'good morning'))
    expect(falas).toHaveLength(1)
    expect(falas[0].opts.vozDaNuvem).toBe('Vivian')
    expect(vozes.vozDoLado('meu', 'en-US').rotulo).toBe('aproximada')
  })

  it('o falante sem estimativa (ou indeterminado) fica com a voz de sempre: nenhum id no pedido', async () => {
    const { controle, vozes, falas } = montar(true)
    await vozes.precarregar(['en'])
    controle.medirFalante('outro', voz(170, 3), TAXA) // zona de sobreposição: indeterminado
    controle.tocar('outro')
    controle.aoFimDaFala({ segId: 's1', source: 'mic', lado: 'outro' })
    controle.aoTraduzirFinal(traduzida('s1', 'bom dia'))
    expect(falas[0].opts.vozDaNuvem).toBeUndefined()
    expect(controle.precisaMedirFalante('outro')).toBe(true) // tenta de novo na próxima fala
  })

  it('a escolha manual vence a automática, e "Sempre a mesma voz" desliga tudo', async () => {
    const { controle, vozes, falas } = montar(true)
    await vozes.precarregar(['en'])
    controle.medirFalante('meu', voz(220, 3), TAXA)
    vozes.escolher('meu', 'Ryan')
    controle.tocar('meu')
    controle.aoFimDaFala({ segId: 's1', source: 'mic', lado: 'meu' })
    controle.aoTraduzirFinal(traduzida('s1', 'good morning'))
    expect(falas[0].opts.vozDaNuvem).toBe('Ryan')
    expect(vozes.vozDoLado('meu', 'en').rotulo).toBe('escolhida')

    vozes.definirSempreAMesma(true)
    expect(vozes.idDaVoz('meu', 'en')).toBeUndefined()
    expect(controle.precisaMedirFalante('meu')).toBe(false)
  })

  it('flag desligada: nenhuma rota é chamada, nenhum PCM medido, nenhum id enviado', async () => {
    const { controle, vozes, falas, buscar } = montar(false)
    await vozes.precarregar(['pt-BR', 'en-US'])
    expect(buscar).not.toHaveBeenCalled()
    expect(controle.precisaMedirFalante('meu')).toBe(false)
    controle.medirFalante('meu', voz(220, 3), TAXA)
    controle.tocar('meu')
    controle.aoFimDaFala({ segId: 's1', source: 'mic', lado: 'meu' })
    controle.aoTraduzirFinal(traduzida('s1', 'good morning'))
    expect(falas[0].opts.vozDaNuvem).toBeUndefined()
    expect(vozes.haEscolha('en')).toBe(false)
  })

  it('o catálogo vem uma vez por idioma e o servidor sem a nuvem deixa a lista vazia', async () => {
    const buscar = vi.fn(async () => ({ ...CATALOGO, nuvem: false, vozes: [] }))
    const vozes = criarVozesDoInterprete({ buscar, ativo: () => true })
    await vozes.precarregar(['en-US', 'en-GB', 'en'])
    expect(buscar).toHaveBeenCalledTimes(1)
    expect(vozes.haEscolha('en')).toBe(false)
  })

  it('o catálogo que falha não derruba a conversa: lista vazia, voz de sempre', async () => {
    const vozes = criarVozesDoInterprete({
      buscar: vi.fn(async () => {
        throw new Error('rede')
      }),
      ativo: () => true,
    })
    await expect(vozes.precarregar(['en'])).resolves.toBeUndefined()
    expect(vozes.haEscolha('en')).toBe(false)
  })

  it('um medidor que lança não derruba o controle', () => {
    const controle = criarControleDoInterprete({
      idiomas: () => ({ meu: 'pt-BR', outro: 'en-US' }),
      microfone: { abrir: vi.fn(), fechar: vi.fn() },
      motor: () => ({ speak: vi.fn(), cancel: vi.fn() }),
      nomeDoMotor: () => 'x',
      medidorDeFalante: {
        precisa: () => true,
        medir: () => {
          throw new Error('boom')
        },
      },
    })
    expect(() => controle.medirFalante('meu', voz(220, 3), TAXA)).not.toThrow()
  })
})

describe('a voz da nuvem pede a voz do falante ao servidor', () => {
  it('o id do falante vai no corpo de POST /api/ai/tts; sem id, o corpo é o de sempre', async () => {
    const corpos: unknown[] = []
    const buscar = vi.fn(async (_c: string, init: RequestInit) => {
      corpos.push(JSON.parse(String(init.body)))
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } })
    })
    const nuvem = criarVozDaNuvem({
      buscar,
      guardados: null,
      temDireito: () => true,
      tocador: () => ({
        tocar: async () => {},
        parar: () => {},
        aoTerminar: (cb) => cb(),
        aoFalhar: () => {},
      }),
    })
    nuvem.speak('good morning', { lang: 'en-US', vozDaNuvem: 'Vivian' })
    await vi.advanceTimersByTimeAsync(500)
    nuvem.speak('good night', { lang: 'en-US' })
    await vi.advanceTimersByTimeAsync(500)
    expect(corpos).toEqual([
      { texto: 'good morning', idioma: 'en-US', voz: 'Vivian' },
      { texto: 'good night', idioma: 'en-US' },
    ])
  })
})

describe('o avatar convive com a voz do falante', () => {
  it('o motor envolvido pelo avatar entrega a voz escolhida ao motor de baixo', () => {
    const recebidas: SpeakOptions[] = []
    const base: TtsEngine = { speak: (_t, o) => void recebidas.push(o!), cancel: vi.fn(), isSpeaking: () => false }
    const ligado = ligarAvatarAFala(base)
    ligado.motor.speak('good morning', { lang: 'en-US', vozDaNuvem: 'Vivian' })
    expect(recebidas[0].vozDaNuvem).toBe('Vivian')
  })
})
