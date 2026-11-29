// @vitest-environment jsdom
/**
 * O Karaokê com a mesma escolha de motor da sombra (openspec `sombra-sem-web-speech` 4.1): Web Speech só com
 * `rapidoDoMicPermitido`; sem ele e com a flag `sombra_local`, a fala é transcrita no aparelho; sem a flag, sem nota.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const estado = vi.hoisted(() => ({
  webSpeech: true,
  permitido: true,
  flag: true,
  semFala: false,
  texto: 'Good morning',
}))
const preparar = vi.hoisted(() => vi.fn(async () => undefined))
const fetchEspiao = vi.hoisted(() => vi.fn())

vi.mock('../src/lib/dispositivo/recursos', () => ({
  recursosDoAparelho: () => ({ reconhecimentoDoNavegador: estado.webSpeech }),
}))
vi.mock('../src/lib/dispositivo/perfil', () => ({
  perfilDoDispositivo: () => ({ tipo: 'desktop-sem-gpu', poucaMemoria: false, sinais: { economiaDeDados: false } }),
}))
vi.mock('../src/lib/dispositivo/telaNovaDoQuest', () => ({ noHeadset: () => false }))
vi.mock('../src/lib/consentimentoDeNuvem', () => ({ rapidoDoMicPermitido: () => estado.permitido }))
vi.mock('../src/lib/flags', () => ({ useFlag: () => estado.flag }))
vi.mock('../src/components/Toast', () => ({ toast: { warn: vi.fn(), error: vi.fn() } }))
vi.mock('../src/lib/fala/transcritorDaSombra', () => ({ prepararSombraLocal: preparar, liberarSombraLocal: vi.fn() }))
vi.mock('../src/lib/fala/ouvirFraseNoAparelho', () => ({
  ouvirUmaFrase: async () => ({
    parar: async () => ({ texto: estado.semFala ? '' : estado.texto, duracaoMs: 1500, semFala: estado.semFala }),
    cancelar: vi.fn(),
  }),
}))
vi.mock('../src/lib/comemoracao', () => ({ celebrar: vi.fn() }))
vi.mock('../src/lib/polimento/sentidos', () => ({ sentir: vi.fn() }))
vi.mock('../src/components/minigames/casca/CascaDaRodada', () => ({ useRodada: () => ({ ativo: true }) }))
vi.mock('../src/components/minigames/casca/HudDaRodada', () => ({
  default: () => null,
  usePlacarDaRodada: () => [{ pontos: 0, acertos: 0 }, () => ({ ganho: 0 })],
}))
vi.mock('../src/components/minigames/noQuest', () => ({ SemVozNoQuest: () => null, useVozNoJogo: () => false }))
vi.mock('../src/components/minigames/polimento/textos', async (original) => ({
  ...(await original<typeof import('../src/components/minigames/polimento/textos')>()),
  textosDoJogo: () => null,
}))

const { default: Karaoke } = await import('../src/components/minigames/KaraokeDoPrototipo')

const global = window as unknown as Record<string, unknown>
class Reconhecimento {
  start() {}
  stop() {}
  abort() {}
}
const falas = [{ id: 'k1', texto: 'Good morning', traducao: 'Bom dia', lang: 'en', startMs: 0, endMs: 0 }]
const montar = () => render(<Karaoke falas={falas} audioUrl="" onFinish={() => undefined} onExit={() => undefined} />)
const falar = () => fireEvent.click(document.querySelector('[data-pj="falar"]')!)

beforeEach(() => {
  Object.assign(estado, { webSpeech: true, permitido: true, flag: true, semFala: false, texto: 'Good morning' })
  preparar.mockClear()
  fetchEspiao.mockClear()
  vi.stubGlobal('fetch', fetchEspiao)
  global.webkitSpeechRecognition = Reconhecimento
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  delete global.webkitSpeechRecognition
  vi.unstubAllGlobals()
})

describe('Karaokê: escolha do motor', () => {
  it('adulto com Web Speech: o ramo de sempre, sem aviso de download', () => {
    montar()
    falar()
    expect(screen.queryByTestId('karaoke-local-aviso')).toBeNull()
    expect(preparar).not.toHaveBeenCalled()
  })

  it('CONFORMIDADE: protegido sem o responsável e sem a flag não usa o Web Speech: sem nota, com o motivo', () => {
    estado.permitido = false
    estado.flag = false
    montar()
    expect(document.querySelector('[data-pj="falar"]')).toBeNull()
    expect(screen.getByTestId('karaoke-sem-nota').textContent).toContain('autorização')
  })

  it('sem Web Speech e sem a flag: sem nota', () => {
    estado.webSpeech = false
    estado.flag = false
    montar()
    expect(document.querySelector('[data-pj="falar"]')).toBeNull()
    expect(screen.getByTestId('karaoke-sem-nota')).toBeTruthy()
  })
})

describe('Karaokê: ramo local', () => {
  it('protegido com a flag: pede o aceite, baixa, grava, para e dá a nota sem rede', async () => {
    estado.permitido = false
    montar()
    falar()
    expect(screen.getByTestId('karaoke-local-aviso').textContent).toContain('67 MB')
    expect(preparar).not.toHaveBeenCalled()
    expect(fetchEspiao).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Baixar e continuar'))
    await waitFor(() => expect(document.querySelector('.pj-ouvindo')).toBeTruthy())
    expect(preparar).toHaveBeenCalledWith('local-moonshine-base', expect.any(Function))
    await act(async () => {
      falar() // o mesmo botão encerra a gravação
    })
    await waitFor(() => expect(document.querySelector('.pj-pct')?.textContent).toBe('100%'))
    expect(fetchEspiao).not.toHaveBeenCalled()
  })

  it('já aceitou antes: não pergunta de novo', async () => {
    estado.webSpeech = false
    localStorage.setItem('babel.sombraLocal.aceitou.local-moonshine-base', '1')
    montar()
    falar()
    await waitFor(() => expect(document.querySelector('.pj-ouvindo')).toBeTruthy())
    expect(screen.queryByTestId('karaoke-local-aviso')).toBeNull()
  })

  it('"Agora não" fecha o aviso sem baixar', () => {
    estado.webSpeech = false
    montar()
    falar()
    fireEvent.click(screen.getByText('Agora não'))
    expect(screen.queryByTestId('karaoke-local-aviso')).toBeNull()
    expect(preparar).not.toHaveBeenCalled()
  })

  it('sem fala: não inventa nota', async () => {
    estado.webSpeech = false
    estado.semFala = true
    localStorage.setItem('babel.sombraLocal.aceitou.local-moonshine-base', '1')
    montar()
    falar()
    await waitFor(() => expect(document.querySelector('.pj-ouvindo')).toBeTruthy())
    await act(async () => {
      falar()
    })
    await waitFor(() => expect(document.querySelector('.pj-ouvindo')).toBeNull())
    expect(document.querySelector('.pj-pct')).toBeNull()
  })
})
