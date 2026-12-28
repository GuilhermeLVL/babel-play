// @vitest-environment jsdom
/** A PRIMEIRA VISITA presume as flags do build (`VITE_FLAGS_DE_FABRICA`); a resposta do servidor, guardada, manda sempre. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const carregar = async () => {
  vi.resetModules()
  return import('../src/lib/flagsCache')
}
beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllEnvs())

it('sem nada guardado, vale a lista do build', async () => {
  vi.stubEnv('VITE_FLAGS_DE_FABRICA', 'visual_sinal, navegacao_simples')
  const { flagLigada } = await carregar()
  expect(flagLigada('visual_sinal')).toBe(true)
  expect(flagLigada('navegacao_simples')).toBe(true)
  expect(flagLigada('anuncios')).toBe(false)
})

it('o que o servidor respondeu manda, inclusive para desligar', async () => {
  vi.stubEnv('VITE_FLAGS_DE_FABRICA', 'visual_sinal')
  localStorage.setItem('babel.flags', JSON.stringify({ visual_sinal: { ligada: false } }))
  const { flagLigada } = await carregar()
  expect(flagLigada('visual_sinal')).toBe(false)
})

it('sem a variável, nada é presumido', async () => {
  const { flagLigada } = await carregar()
  expect(flagLigada('visual_sinal')).toBe(false)
})
