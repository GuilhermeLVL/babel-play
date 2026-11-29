// @vitest-environment jsdom
/**
 * O palpite "O que o aparelho entendeu?" do Gravador no aparelho (openspec `sombra-sem-web-speech` 4.2): onde não há
 * Web Speech, ou o perfil protegido não pode usá-lo, e com a flag `sombra_local`, o palpite vem do modelo local, com o
 * aceite do download antes do primeiro uso e nenhuma requisição.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const estado = vi.hoisted(() => ({ webSpeech: false, permitido: true, flag: true, texto: 'we ship it' }))
const preparar = vi.hoisted(() => vi.fn(async () => undefined))
const ouvir = vi.hoisted(() => vi.fn())
const fetchEspiao = vi.hoisted(() => vi.fn())

vi.mock('../src/lib/dispositivo/perfil', () => ({
  perfilDoDispositivo: () => ({ tipo: 'desktop-sem-gpu', poucaMemoria: false, sinais: { economiaDeDados: false } }),
}))
vi.mock('../src/lib/consentimentoDeNuvem', () => ({ rapidoDoMicPermitido: () => estado.permitido }))
vi.mock('../src/lib/flags', () => ({ useFlag: () => estado.flag }))
vi.mock('../src/lib/polimento/sentidos', () => ({ sentir: vi.fn() }))
vi.mock('../src/lib/polimento/revisao', () => ({ chegarPalpite: vi.fn(), varrerOnda: vi.fn() }))
vi.mock('../src/lib/fala/transcritorDaSombra', () => ({ prepararSombraLocal: preparar, liberarSombraLocal: vi.fn() }))
vi.mock('../src/lib/fala/ouvirFraseNoAparelho', () => ({
  ouvirUmaFrase: async () => {
    const sessao = {
      parar: vi.fn(async () => ({ texto: estado.texto, duracaoMs: 1200, semFala: false })),
      cancelar: vi.fn(),
    }
    ouvir(sessao)
    return sessao
  },
}))

const { default: Gravador } = await import('../src/components/views/revisao/enxuta/Gravador')

function microfone() {
  const trilha = { stop: vi.fn() }
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [trilha] }))
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  class Falso {
    state = 'inactive'
    mimeType = 'audio/webm'
    ondataavailable: ((e: { data: Blob }) => void) | null = null
    onstop: (() => void) | null = null
    start() {
      this.state = 'recording'
    }
    stop() {
      this.state = 'inactive'
      this.ondataavailable?.({ data: new Blob([new Uint8Array(40).fill(3)], { type: 'audio/webm' }) })
      this.onstop?.()
    }
  }
  vi.stubGlobal('MediaRecorder', Falso)
}

class Reconhecimento {
  start() {}
  stop() {}
}
const win = window as unknown as Record<string, unknown>

beforeEach(() => {
  Object.assign(estado, { webSpeech: false, permitido: true, flag: true, texto: 'we ship it' })
  preparar.mockClear()
  ouvir.mockClear()
  fetchEspiao.mockClear()
  vi.stubGlobal('fetch', fetchEspiao)
  localStorage.clear()
  microfone()
  URL.createObjectURL = vi.fn(() => 'blob:teste')
  URL.revokeObjectURL = vi.fn()
  vi.stubGlobal(
    'Audio',
    class {
      onended: (() => void) | null = null
      onerror: (() => void) | null = null
      pause() {}
      play() {
        queueMicrotask(() => this.onended?.())
        return Promise.resolve()
      }
    },
  )
})
afterEach(() => {
  cleanup()
  delete win.webkitSpeechRecognition
  vi.unstubAllGlobals()
})

const montar = () => render(<Gravador frase="We ship it." idioma="en" originalGravada={false} />)
const gravarEParar = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Gravar a minha voz' }))
  await act(async () => {})
  fireEvent.click(screen.getByRole('button', { name: 'Parar de gravar' }))
  await act(async () => {})
  await waitFor(() => expect(screen.getByRole('button', { name: /Ouvir de novo/ })).toBeTruthy(), { timeout: 8000 })
}

describe('Gravador: palpite no aparelho', () => {
  it('sem a flag e sem Web Speech: sem palpite', async () => {
    estado.flag = false
    montar()
    await gravarEParar()
    expect(screen.queryByRole('button', { name: /O que o aparelho entendeu/ })).toBeNull()
  })

  it('com a flag e sem Web Speech: pede o aceite (sem baixar nem requisição), baixa, grava de novo e mostra o palpite', async () => {
    montar()
    await gravarEParar()
    expect(ouvir).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /O que o aparelho entendeu/ }))
    expect(screen.getByTestId('gravador-palpite-local-aviso').textContent).toContain('67 MB')
    expect(preparar).not.toHaveBeenCalled()
    expect(fetchEspiao).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Baixar e gravar de novo/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Parar de gravar' })).toBeTruthy())
    expect(preparar).toHaveBeenCalledWith('local-moonshine-base', expect.any(Function))
    await waitFor(() => expect(ouvir).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: 'Parar de gravar' }))
    await act(async () => {})
    await waitFor(() => expect(screen.getByRole('button', { name: /Ouvir de novo/ })).toBeTruthy(), { timeout: 8000 })
    fireEvent.click(screen.getByRole('button', { name: /O que o aparelho entendeu/ }))
    expect(await screen.findByText(/we ship it/)).toBeTruthy()
    expect(fetchEspiao).not.toHaveBeenCalled()
  }, 20000)

  it('já aceitou antes: a primeira gravação já ouve no aparelho', async () => {
    localStorage.setItem('babel.sombraLocal.aceitou.local-moonshine-base', '1')
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Gravar a minha voz' }))
    await act(async () => {})
    await waitFor(() => expect(ouvir).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: 'Parar de gravar' }))
    await act(async () => {})
    await waitFor(() => expect(screen.getByRole('button', { name: /Ouvir de novo/ })).toBeTruthy(), { timeout: 8000 })
    fireEvent.click(screen.getByRole('button', { name: /O que o aparelho entendeu/ }))
    expect(await screen.findByText(/we ship it/)).toBeTruthy()
    expect(screen.queryByTestId('gravador-palpite-local-aviso')).toBeNull()
  }, 20000)

  it('CONFORMIDADE: protegido sem o responsável, com Web Speech no navegador, usa o local e nunca o Web Speech', async () => {
    estado.permitido = false
    win.webkitSpeechRecognition = Reconhecimento
    montar()
    await gravarEParar()
    fireEvent.click(screen.getByRole('button', { name: /O que o aparelho entendeu/ }))
    expect(screen.getByTestId('gravador-palpite-local-aviso')).toBeTruthy()
  }, 15000)

  it('protegido sem o responsável e sem a flag: sem palpite algum', async () => {
    estado.permitido = false
    estado.flag = false
    win.webkitSpeechRecognition = Reconhecimento
    montar()
    await gravarEParar()
    expect(screen.queryByRole('button', { name: /O que o aparelho entendeu/ })).toBeNull()
  }, 15000)

  it('adulto com Web Speech: o palpite de sempre (pede ligar o reconhecimento do navegador)', async () => {
    win.webkitSpeechRecognition = Reconhecimento
    montar()
    await gravarEParar()
    fireEvent.click(screen.getByRole('button', { name: /O que o aparelho entendeu/ }))
    expect(screen.queryByTestId('gravador-palpite-local-aviso')).toBeNull()
    expect(screen.getByRole('button', { name: /Ligar o palpite e gravar de novo/ })).toBeTruthy()
  }, 15000)
})
