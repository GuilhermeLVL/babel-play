// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { apiFetch } from '../src/data/funil'
import { leiturasDaTela, ligarMemoriaDeLeituras, VALE_MS } from '../src/data/memoriaDeLeituras'
import { patchUiSettings } from '../src/data/rotas/settings'

/* Nos testes o build é o self-host: identidade `selfhost`, sem token. */
let desligar: () => void
let corpo = '["a"]'
const rede = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(new Response(corpo, { status: 200 })))
const ler = async (url: string, init?: RequestInit) => (await apiFetch(url, init)).json()

beforeEach(() => {
  corpo = '["a"]'
  rede.mockClear()
  vi.stubGlobal('fetch', rede)
  vi.useFakeTimers({ toFake: ['Date'] })
  desligar = ligarMemoriaDeLeituras()
})
afterEach(() => {
  desligar()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('a memória curta das leituras', () => {
  it('a mesma leitura de novo, e duas ao mesmo tempo, fazem um pedido só', async () => {
    const [a, b] = await Promise.all([ler('/api/vocab'), ler('/api/vocab')])
    expect([a, b, await ler('/api/vocab')]).toEqual([['a'], ['a'], ['a']])
    expect(rede).toHaveBeenCalledOnce()
  })

  it('uma escrita, no começo e no fim, faz a próxima leitura ir ao servidor', async () => {
    await ler('/api/vocab')
    corpo = '["b"]'
    await apiFetch('/api/vocab', { method: 'POST', body: '{}' })
    expect(await ler('/api/vocab')).toEqual(['b'])
  })

  it('a leitura que correu junto com a escrita não vale depois dela', async () => {
    let soltar: () => void = () => undefined
    const espera = new Promise<void>((r) => (soltar = r))
    rede.mockImplementationOnce(async () => {
      await espera
      return new Response('{}', { status: 200 })
    })
    const escrita = apiFetch('/api/settings', { method: 'PATCH', body: '{}' })
    expect(await ler('/api/vocab')).toEqual(['a'])
    corpo = '["b"]'
    soltar()
    await escrita
    expect(await ler('/api/vocab')).toEqual(['b'])
  })

  it('a medição do app não apaga a memória', async () => {
    await ler('/api/vocab')
    await apiFetch('/api/metricas/captura', { method: 'POST', body: '{}' })
    await ler('/api/vocab')
    expect(rede).toHaveBeenCalledTimes(2)
  })

  it('vencida, vai ao servidor de novo', async () => {
    await ler('/api/vocab')
    corpo = '["b"]'
    vi.setSystemTime(Date.now() + VALE_MS + 1)
    expect(await ler('/api/vocab')).toEqual(['b'])
  })

  it('salvar uma preferência mescla sobre o que está no servidor agora, e não sobre a leitura lembrada', async () => {
    corpo = JSON.stringify({ ui: '{"tema":"claro"}' })
    await ler('/api/settings')
    corpo = JSON.stringify({ ui: '{"tema":"escuro"}' }) // outro aparelho gravou
    await patchUiSettings({ letra: 'grande' })
    const gravado = rede.mock.calls.find(([, init]) => init?.method === 'PUT')![1]!
    expect(JSON.parse(gravado.body as string)).toEqual({ ui: { tema: 'escuro', letra: 'grande' } })
  })

  it('voltar à aba revalida; a falha não é lembrada; o que não está na lista sempre sai', async () => {
    await ler('/api/vocab')
    document.dispatchEvent(new Event('visibilitychange'))
    await ler('/api/vocab')
    expect(rede).toHaveBeenCalledTimes(2)
    rede.mockResolvedValueOnce(new Response('{}', { status: 500 }))
    expect((await apiFetch('/api/sessions')).status).toBe(500)
    expect((await apiFetch('/api/sessions')).status).toBe(200)
    rede.mockClear()
    await ler('/api/vocab/para-jogo?limite=2')
    await ler('/api/vocab/para-jogo?limite=2')
    await ler('/api/me')
    await ler('/api/me')
    expect(rede).toHaveBeenCalledTimes(4)
  })

  it('a tela que sai cancela só para ela', async () => {
    const saiu = new AbortController()
    const dela = apiFetch('/api/vocab', { signal: saiu.signal })
    const outra = ler('/api/vocab')
    saiu.abort(new Error('saiu'))
    await expect(dela).rejects.toThrow('saiu')
    expect(await outra).toEqual(['a'])
  })

  it('adianta para o menu os endereços que a tela já pediu, com os parâmetros', async () => {
    expect(leiturasDaTela('library')).toEqual(['/api/sessions', '/api/settings'])
    await ler('/api/vocab/conteudo?idioma=en')
    expect(leiturasDaTela('library')).toContain('/api/vocab/conteudo?idioma=en')
  })
})
