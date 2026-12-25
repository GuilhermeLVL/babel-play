// @vitest-environment jsdom
/**
 * ANTES DO APP NO SINAL (flag `visual_sinal`): a porta e os primeiros passos usam a casca `PortaSinal`, com o mesmo
 * formulário e as mesmas gravações. Sem a flag, a casca de antes (coberta por `funil-login` e `onboardingDialogo`).
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const saveSettings = vi.fn(async (..._a: unknown[]) => ({}))
vi.mock('../src/data/api', () => ({
  saveSettings: (...a: unknown[]) => saveSettings(...a),
  patchUiSettings: vi.fn(async () => ({})),
}))
vi.mock('../src/lib/langConfig', async (orig) => ({
  ...(await orig<typeof import('../src/lib/langConfig')>()),
  saveLangConfig: vi.fn(async () => undefined),
}))
vi.mock('../src/lib/flags', async (orig) => ({
  ...(await orig<typeof import('../src/lib/flags')>()),
  useFlag: (f: string) => f === 'visual_sinal',
}))
vi.mock('../src/components/sinal/PalcoSinal', () => ({ default: () => null }))

import CascaDeEntradaDoQuest from '../src/components/auth/quest/CascaDeEntradaDoQuest'
import Onboarding from '../src/components/Onboarding'
import { cenaPedida } from '../src/lib/sinal/cenas'

afterEach(cleanup)

describe('a porta', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('mostra os quatro momentos, dá uma volta e para no primeiro', () => {
    render(<CascaDeEntradaDoQuest testId="porta">formulário</CascaDeEntradaDoQuest>)
    expect(screen.getByTestId('porta').className).toContain('st-porta')
    expect(screen.getByText('formulário')).toBeTruthy()
    const atual = () =>
      screen.getAllByRole('button').find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent
    expect(atual()).toBe('Ouça')
    const vistos = [1, 2, 3, 4, 5, 6].map(() => {
      act(() => void vi.advanceTimersByTime(5300))
      return atual()
    })
    expect(vistos).toEqual(['Guarde', 'Jogue', 'Leia', 'Ouça', 'Ouça', 'Ouça'])
  })

  it('quem escolhe um momento fica nele', () => {
    render(<CascaDeEntradaDoQuest>x</CascaDeEntradaDoQuest>)
    fireEvent.click(screen.getByRole('button', { name: 'Jogue' }))
    act(() => void vi.advanceTimersByTime(20_000))
    expect(screen.getByText('Revise brincando.')).toBeTruthy()
    expect(cenaPedida()?.cena).toEqual({ tipo: 'objeto', nome: 'controle' })
  })

  it('com cena própria, não há momentos', () => {
    render(
      <CascaDeEntradaDoQuest cena={{ tipo: 'objeto', nome: 'calendario' }} hero={{ subtitle: 'por quê' }}>
        x
      </CascaDeEntradaDoQuest>,
    )
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('por quê')).toBeTruthy()
  })
})

describe('os primeiros passos', () => {
  it('a cena acompanha o idioma e o jeito de usar', () => {
    render(<Onboarding onComplete={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Francês' }))
    expect(cenaPedida()?.cena).toEqual({ tipo: 'texto', texto: 'bonjour' })
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    fireEvent.click(screen.getByRole('radio', { name: /Leitura tranquila/ }))
    expect(cenaPedida()?.cena).toEqual({ tipo: 'objeto', nome: 'livro' })
    expect(localStorage.getItem('babel.age_profile')).toBe('senior')
  })

  it('pular leva ao último passo, e "Começar" grava e entra', async () => {
    const onComplete = vi.fn()
    render(<Onboarding onComplete={onComplete} />)
    fireEvent.click(screen.getByRole('button', { name: 'Pular apresentação' }))
    expect(screen.getByText('6 de 6')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Pular apresentação' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }))
    await waitFor(() => expect(onComplete).toHaveBeenCalled())
    expect(saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ ui: expect.objectContaining({ onboarded: true, providerMode: 'local' }) }),
    )
  })
})
