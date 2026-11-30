// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { detectarSaidasVirtuais } from '../src/lib/voz/dispositivoVirtual'
import { type ContextoDeSaida, criarSaidaParaChamada } from '../src/lib/voz/saidaParaChamada'

/** Um `AudioContext` falso: registra o sink e termina cada fonte na hora. */
function contextoFalso(opcoes: { setSinkId?: ContextoDeSaida['setSinkId'] | null; resume?: () => Promise<void> } = {}) {
  const sinks: Array<string | { type: 'none' }> = []
  const nota = { hz: 0, tocou: 0 }
  const ctx = {
    currentTime: 0,
    destination: {} as AudioNode,
    setSinkId:
      opcoes.setSinkId === null
        ? undefined
        : (opcoes.setSinkId ??
          (async (id: string | { type: 'none' }) => {
            sinks.push(id)
          })),
    createOscillator() {
      const osc = {
        frequency: { value: 0 },
        connect: (n: unknown) => n,
        onended: null as null | (() => void),
        start: () => {
          nota.hz = osc.frequency.value
          nota.tocou++
        },
        stop: () => queueMicrotask(() => osc.onended?.()),
      }
      return osc as unknown as OscillatorNode
    },
    createGain: () =>
      ({
        gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
        connect: (n: unknown) => n,
      }) as unknown as GainNode,
    createBuffer: (_c: number, n: number) => ({ length: n, copyToChannel: vi.fn() }) as unknown as AudioBuffer,
    createBufferSource() {
      const f = {
        buffer: null,
        connect: vi.fn(),
        onended: null as null | (() => void),
        start: () => queueMicrotask(() => f.onended?.()),
      }
      return f as unknown as AudioBufferSourceNode
    },
    decodeAudioData: async () => ({ length: 10 }) as unknown as AudioBuffer,
    resume: opcoes.resume ?? (async () => {}),
    close: vi.fn(async () => {}),
  } satisfies ContextoDeSaida
  return { ctx: ctx as ContextoDeSaida, sinks, nota }
}

describe('saidaParaChamada', () => {
  it('escolhe o dispositivo e toca o tom nele', async () => {
    const { ctx, sinks, nota } = contextoFalso()
    const s = criarSaidaParaChamada({ criarContexto: () => ctx })
    expect(s.suportada()).toBe(true)
    expect(await s.escolher('cabo-1')).toBe(true)
    expect(sinks).toEqual(['cabo-1'])
    expect(s.dispositivo()).toBe('cabo-1')
    expect(await s.tocarTom({ hz: 523 })).toBe(true)
    expect(nota).toEqual({ hz: 523, tocou: 1 })
  })

  it('toca PCM e bytes só com dispositivo escolhido; sem ele devolve false (o chamador lê no aparelho)', async () => {
    const { ctx } = contextoFalso()
    const s = criarSaidaParaChamada({ criarContexto: () => ctx })
    expect(await s.tocarPcm(new Float32Array(100), 24000)).toBe(false)
    await s.escolher('cabo-1')
    expect(await s.tocarPcm(new Float32Array(100), 24000)).toBe(true)
    expect(await s.tocarBytes(new ArrayBuffer(8))).toBe(true)
  })

  it('cai para a saída padrão quando o dispositivo some da lista', async () => {
    const { ctx, sinks } = contextoFalso()
    const aoCair = vi.fn()
    const s = criarSaidaParaChamada({ criarContexto: () => ctx, aoCair })
    await s.escolher('cabo-1')
    s.aoMudarAsSaidas(['cabo-1', 'fone'])
    expect(s.dispositivo()).toBe('cabo-1')
    s.aoMudarAsSaidas(['fone'])
    await Promise.resolve()
    await Promise.resolve()
    expect(s.dispositivo()).toBe('')
    expect(sinks.at(-1)).toBe('')
    expect(aoCair).toHaveBeenCalledWith('sumiu')
    expect(await s.tocarTom()).toBe(false)
  })

  it('setSinkId que rejeita volta ao padrão, avisa e não lança', async () => {
    const chamadas: string[] = []
    const { ctx } = contextoFalso({
      setSinkId: async (id) => {
        chamadas.push(String(id))
        if (id === 'ruim') throw new Error('NotFoundError')
      },
    })
    const aoCair = vi.fn()
    const s = criarSaidaParaChamada({ criarContexto: () => ctx, aoCair })
    expect(await s.escolher('ruim')).toBe(false)
    expect(chamadas).toEqual(['ruim', ''])
    expect(aoCair).toHaveBeenCalledWith('falhou')
    expect(s.dispositivo()).toBe('')
  })

  it('navegador sem setSinkId: não suporta e a escolha falha com motivo', async () => {
    const { ctx } = contextoFalso({ setSinkId: null })
    const aoCair = vi.fn()
    const s = criarSaidaParaChamada({ criarContexto: () => ctx, aoCair })
    expect(s.suportada()).toBe(false)
    expect(await s.escolher('x')).toBe(false)
    expect(aoCair).toHaveBeenCalledWith('sem-suporte')
  })

  it('resume que falha no meio da conversa vira false, não exceção', async () => {
    const { ctx } = contextoFalso({
      resume: async () => {
        throw new Error('fechado')
      },
    })
    const s = criarSaidaParaChamada({ criarContexto: () => ctx })
    await s.escolher('cabo-1')
    expect(await s.tocarTom()).toBe(false)
    expect(s.dispositivo()).toBe('')
  })

  it('encerrar fecha o contexto', async () => {
    const { ctx } = contextoFalso()
    const s = criarSaidaParaChamada({ criarContexto: () => ctx })
    await s.escolher('cabo-1')
    await s.encerrar()
    expect(ctx.close).toHaveBeenCalled()
    expect(s.dispositivo()).toBe('')
  })
})

describe('detectarSaidasVirtuais', () => {
  const fone = { deviceId: 'a', label: 'Fones (Realtek)' }
  it('acha o VB-Cable e o sugere', () => {
    const cabo = { deviceId: 'b', label: 'CABLE Input (VB-Audio Virtual Cable)' }
    const r = detectarSaidasVirtuais([
      fone,
      cabo,
      { deviceId: 'c', label: 'VoiceMeeter Input (VB-Audio VoiceMeeter VAIO)' },
    ])
    expect(r.virtuais).toHaveLength(2)
    expect(r.sugerida).toBe(cabo)
    expect(r.semRotulos).toBe(false)
  })
  it('acha o BlackHole no macOS', () => {
    const bh = { deviceId: 'b', label: 'BlackHole 2ch' }
    expect(detectarSaidasVirtuais([fone, bh]).sugerida).toBe(bh)
  })
  it('sem cabo virtual: nenhuma sugestão', () => {
    const r = detectarSaidasVirtuais([fone, { deviceId: 'default', label: 'Padrão' }])
    expect(r.virtuais).toEqual([])
    expect(r.sugerida).toBeNull()
  })
  it('rótulos vazios (sem permissão de microfone) são reportados, não confundidos com "sem cabo"', () => {
    const r = detectarSaidasVirtuais([{ deviceId: 'a', label: '' }])
    expect(r.semRotulos).toBe(true)
    expect(r.sugerida).toBeNull()
  })
})

describe('saidaParaChamada: parar', () => {
  it('corta a fonte que está tocando na chamada (e não lança sem nada tocando)', async () => {
    const { ctx } = contextoFalso()
    const stop = vi.fn()
    const base = ctx.createBufferSource.bind(ctx)
    ctx.createBufferSource = () => {
      const f = base() as unknown as { start: () => void; stop: () => void; onended?: () => void }
      f.start = () => undefined // fica tocando até o `parar`
      f.stop = () => {
        stop()
        f.onended?.()
      }
      return f as unknown as AudioBufferSourceNode
    }
    const s = criarSaidaParaChamada({ criarContexto: () => ctx })
    expect(() => s.parar()).not.toThrow()
    await s.escolher('cabo-1')
    const tocando = s.tocarBytes(new ArrayBuffer(8))
    await new Promise((r) => setTimeout(r, 5))
    s.parar()
    expect(await tocando).toBe(true)
    expect(stop).toHaveBeenCalledTimes(1)
  })
})
