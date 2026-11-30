/**
 * A PRÉ-CARGA DOS CHUNKS DA CAPTURA (openspec `modelos-confiaveis-e-offline` 4.1): só com internet e conexão barata, uma vez por
 * página, um arquivo de cada vez, e uma falha não derruba as outras nem a captura.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  podePreCarregar,
  preCarregarACaptura,
  reiniciarPreCargaParaTeste,
  urlsDaPreCarga,
} from '../src/lib/captura/preCargaDaCaptura'

beforeEach(reiniciarPreCargaParaTeste)

describe('urlsDaPreCarga', () => {
  it('worker de STT, worker do VAD, modelo do VAD e o runtime do ONNX, na base do ORT', () => {
    const urls = urlsDaPreCarga('https://modelos.exemplo.com/ort/1/')
    expect(urls).toHaveLength(5)
    expect(urls).toContain('/silero_vad_legacy.onnx')
    expect(urls).toContain('https://modelos.exemplo.com/ort/1/ort-wasm-simd-threaded.jsep.wasm')
    expect(urls).toContain('https://modelos.exemplo.com/ort/1/ort-wasm-simd-threaded.jsep.mjs')
    expect(urls.slice(0, 2).every((u) => /whisperWorker|vadWorker|\.js|assets/.test(u))).toBe(true)
  })
  it('sem a variável do espelho, o ORT vem da raiz do app', () => {
    expect(urlsDaPreCarga().filter((u) => u.includes('ort-wasm'))).toEqual([
      '/ort-wasm-simd-threaded.jsep.mjs',
      '/ort-wasm-simd-threaded.jsep.wasm',
    ])
  })
})

describe('podePreCarregar', () => {
  it('só com rede e conexão barata', () => {
    expect(podePreCarregar({ online: false })).toBe(false)
    expect(podePreCarregar({ online: true })).toBe(true)
    expect(podePreCarregar({ online: true, conexao: { saveData: true, effectiveType: '4g' } })).toBe(false)
    expect(podePreCarregar({ online: true, conexao: { effectiveType: '3g' } })).toBe(false)
    expect(podePreCarregar({ online: true, conexao: { effectiveType: '4g' } })).toBe(true)
    expect(podePreCarregar({ online: true, conexao: {} })).toBe(true)
  })
})

describe('preCarregarACaptura', () => {
  it('pede cada arquivo, na ordem, um de cada vez, e só uma vez por página', async () => {
    const em: string[] = []
    let simultaneos = 0
    let maximo = 0
    const buscar = vi.fn(async (u: string) => {
      simultaneos++
      maximo = Math.max(maximo, simultaneos)
      await Promise.resolve()
      em.push(u)
      simultaneos--
    })
    const urls = ['/a.js', '/b.js', '/c.onnx']
    expect(await preCarregarACaptura({ online: true, conexao: null, buscar, urls })).toEqual(urls)
    expect(em).toEqual(urls)
    expect(maximo).toBe(1)
    expect(await preCarregarACaptura({ online: true, conexao: null, buscar, urls })).toEqual([])
    expect(buscar).toHaveBeenCalledTimes(3)
  })

  it('sem rede ou com a economia de dados: não pede nada, e pode tentar de novo depois', async () => {
    const buscar = vi.fn(async () => undefined)
    expect(await preCarregarACaptura({ online: false, buscar, urls: ['/a'] })).toEqual([])
    expect(await preCarregarACaptura({ online: true, conexao: { saveData: true }, buscar, urls: ['/a'] })).toEqual([])
    expect(buscar).not.toHaveBeenCalled()
    expect(await preCarregarACaptura({ online: true, conexao: null, buscar, urls: ['/a'] })).toEqual(['/a'])
  })

  it('um arquivo que falha não impede os outros nem lança', async () => {
    const buscar = vi.fn(async (u: string) => {
      if (u === '/b') throw new Error('404')
    })
    expect(await preCarregarACaptura({ online: true, conexao: null, buscar, urls: ['/a', '/b', '/c'] })).toEqual([
      '/a',
      '/c',
    ])
  })
})
