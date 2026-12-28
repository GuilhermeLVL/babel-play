// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const autorizar = vi.hoisted(() => vi.fn(() => Promise.resolve(true)))
vi.mock('../src/lib/consentimentoDeNuvem', () => ({ useConsentimentoDeNuvem: () => ({ consentiu: false, autorizar }) }))
vi.mock('../src/lib/entitlements', () => ({
  getEntitlements: () => ({ managedCloudLlm: true, managedCloudStt: true }),
}))

beforeEach(() => {
  localStorage.clear()
  vi.resetModules()
})
afterEach(cleanup)

const abrir = async () => {
  const { AvisoDeNuvemDoSinal } = await import('../src/components/AvisoDeNuvemSemConsentimento')
  const { pedirAvisoDeNuvem } = await import('../src/lib/sinal/avisoDeNuvem')
  return { AvisoDeNuvemDoSinal, pedirAvisoDeNuvem }
}

it('aparece na tela pronta, some legendando e volta quando a pessoa pede em "Ajustes"', async () => {
  const { AvisoDeNuvemDoSinal, pedirAvisoDeNuvem } = await abrir()
  const { rerender } = render(<AvisoDeNuvemDoSinal pronta />)
  expect(screen.getByTestId('aviso-de-nuvem')).toBeTruthy()
  rerender(<AvisoDeNuvemDoSinal pronta={false} />)
  expect(screen.queryByTestId('aviso-de-nuvem')).toBeNull()
  act(() => pedirAvisoDeNuvem())
  fireEvent.click(screen.getByRole('button', { name: 'Autorizar IA de nuvem' }))
  expect(autorizar).toHaveBeenCalledOnce()
})

it('"Agora não" vale também na próxima visita', async () => {
  const antes = await abrir()
  render(<antes.AvisoDeNuvemDoSinal pronta />)
  fireEvent.click(screen.getByRole('button', { name: 'Agora não' }))
  expect(screen.queryByTestId('aviso-de-nuvem')).toBeNull()
  cleanup()
  vi.resetModules()
  const depois = await abrir()
  render(<depois.AvisoDeNuvemDoSinal pronta />)
  expect(screen.queryByTestId('aviso-de-nuvem')).toBeNull()
})
