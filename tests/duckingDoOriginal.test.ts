// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { criarDuckingDoOriginal, criarPausaDeEles } from '../src/lib/captura/duckingDoOriginal'

describe('ducking do original', () => {
  it('abaixa na leitura e volta ao fim', () => {
    const ganho = { gain: { value: 1 } }
    const d = criarDuckingDoOriginal({ ganho })
    d.aoComecarALeitura()
    expect(ganho.gain.value).toBe(0.15)
    expect(d.abaixado()).toBe(true)
    d.aoTerminarALeitura()
    expect(ganho.gain.value).toBe(1)
    expect(d.abaixado()).toBe(false)
  })

  it('leituras sobrepostas só devolvem o volume quando a última acaba', () => {
    const ganho = { gain: { value: 0.8 } }
    const d = criarDuckingDoOriginal({ ganho })
    d.aoComecarALeitura()
    d.aoComecarALeitura()
    d.aoTerminarALeitura()
    expect(ganho.gain.value).toBe(0.15)
    d.aoTerminarALeitura()
    expect(ganho.gain.value).toBe(0.8)
  })

  it('não sobe um volume que já estava mais baixo que o nível de ducking', () => {
    const ganho = { gain: { value: 0.05 } }
    const d = criarDuckingDoOriginal({ ganho })
    d.aoComecarALeitura()
    expect(ganho.gain.value).toBe(0.05)
  })

  it('usa a rampa do AudioContext quando há relógio, e parar() restaura', () => {
    const setTargetAtTime = vi.fn()
    const ganho = { gain: { value: 1, setTargetAtTime } }
    const d = criarDuckingDoOriginal({ ganho, agora: () => 10 })
    d.aoComecarALeitura()
    expect(setTargetAtTime).toHaveBeenLastCalledWith(0.15, 10, expect.any(Number))
    d.parar()
    expect(setTargetAtTime).toHaveBeenLastCalledWith(1, 10, expect.any(Number))
    expect(d.abaixado()).toBe(false)
  })

  it('um fim sem começo não faz nada', () => {
    const ganho = { gain: { value: 1 } }
    criarDuckingDoOriginal({ ganho }).aoTerminarALeitura()
    expect(ganho.gain.value).toBe(1)
  })
})

describe('pausa de "Eles" durante a leitura', () => {
  function montar(semLaco = false) {
    const pausar = vi.fn()
    const retomar = vi.fn()
    vi.useFakeTimers()
    const p = criarPausaDeEles({ pausar, retomar, semLaco: () => semLaco, caudaMs: 800 })
    return { p, pausar, retomar }
  }

  it('pausa na leitura e retoma só depois da cauda de eco', () => {
    const { p, pausar, retomar } = montar()
    p.aoComecarALeitura()
    expect(pausar).toHaveBeenCalledTimes(1)
    p.aoTerminarALeitura()
    vi.advanceTimersByTime(799)
    expect(retomar).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(retomar).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('uma leitura nova dentro da cauda mantém a pausa (sem pausar de novo)', () => {
    const { p, pausar, retomar } = montar()
    p.aoComecarALeitura()
    p.aoTerminarALeitura()
    vi.advanceTimersByTime(400)
    p.aoComecarALeitura()
    vi.advanceTimersByTime(2000)
    expect(retomar).not.toHaveBeenCalled()
    expect(pausar).toHaveBeenCalledTimes(1)
    p.aoTerminarALeitura()
    vi.advanceTimersByTime(800)
    expect(retomar).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('com restrictOwnAudio (sem laço) nunca pausa', () => {
    const { p, pausar } = montar(true)
    p.aoComecarALeitura()
    expect(pausar).not.toHaveBeenCalled()
    expect(p.pausada()).toBe(false)
    vi.useRealTimers()
  })

  it('parar() retoma na hora e cancela a espera', () => {
    const { p, retomar } = montar()
    p.aoComecarALeitura()
    p.parar()
    expect(retomar).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(5000)
    expect(retomar).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
