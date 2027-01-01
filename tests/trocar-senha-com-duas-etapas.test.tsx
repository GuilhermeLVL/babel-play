// @vitest-environment jsdom
/** Trocar a senha: a conta com duas etapas confirma com o código (sem entrar de novo); a comum manda o captcha junto. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  listTotpFactors: vi.fn(),
  verificarSegundoFator: vi.fn(),
  signInEmail: vi.fn(),
  updatePassword: vi.fn(),
  signOut: vi.fn(),
  chave: null as string | null,
}))
vi.mock('../src/lib/auth', () => m)
vi.mock('../src/lib/turnstile', () => ({ chaveDoTurnstile: () => m.chave }))
vi.mock('../src/components/auth/CaptchaDaPorta', () => ({
  default: ({ onToken }: { onToken: (t: string) => void }) => (
    <button onClick={() => onToken('resposta')}>captcha</button>
  ),
}))
vi.mock('../src/lib/supabase', () => {
  const supabase = {
    auth: { signOut: async () => ({ error: null }), getUser: async () => ({ data: { user: { identities: [] } } }) },
  }
  return { supabase, authRequired: true, carregarSupabase: async () => supabase, getAccessToken: async () => null }
})

import DialogosDaConta from '../src/components/views/ajustes/DialogosDaConta'

const abrir = async () => {
  render(
    <DialogosDaConta
      qual="senha"
      email="a@x.com"
      aoFechar={() => {}}
      aoMudar={() => {}}
      aoIrParaPrivacidade={() => {}}
    />,
  )
  await act(async () => {})
}
const preencher = (rotulo: string, v: string) =>
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: v } })
const trocar = () =>
  act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Trocar senha', hidden: true })))

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
  }
  for (const f of Object.values(m)) if (typeof f === 'function') f.mockReset()
  m.updatePassword.mockResolvedValue({ ok: true })
  m.chave = null
})
afterEach(cleanup)

describe('Trocar senha', () => {
  it('com duas etapas: pede o código e nunca entra de novo com a senha', async () => {
    m.listTotpFactors.mockResolvedValue([{ id: 'f', verified: true }])
    m.verificarSegundoFator.mockResolvedValue({ ok: true })
    await abrir()
    preencher('Código do app autenticador', '123456')
    preencher('Senha nova', 'Umasenha8boa!')
    await trocar()
    expect(m.verificarSegundoFator).toHaveBeenCalledWith('123456')
    expect(m.signInEmail).not.toHaveBeenCalled()
    expect(m.updatePassword).toHaveBeenCalledWith('Umasenha8boa!')
  })

  it('sem duas etapas e com captcha: espera a verificação e a manda junto', async () => {
    m.chave = 'site-key'
    m.listTotpFactors.mockResolvedValue([])
    m.signInEmail.mockResolvedValue({ ok: true })
    await abrir()
    preencher('Sua senha atual', 'antiga123')
    preencher('Senha nova', 'Umasenha8boa!')
    await trocar()
    expect(m.signInEmail).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByText('captcha'))
    await trocar()
    expect(m.signInEmail).toHaveBeenCalledWith('a@x.com', 'antiga123', { captchaToken: 'resposta' })
    expect(m.updatePassword).toHaveBeenCalledTimes(1)
  })
})
