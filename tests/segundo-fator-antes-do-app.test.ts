// @vitest-environment jsdom
/**
 * Quem entra com a verificação em duas etapas ligada via o app ABRIR e só depois a tela do código. Agora o App espera a
 * resposta; e a renovação do token da mesma conta não volta a esperar (desmontaria o app no meio do uso).
 */
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  avisar: null as null | ((e: string, s: unknown) => void),
  precisa: vi.fn(),
  sessao: { user: { id: 'u1' } } as unknown,
}))
vi.mock('../src/lib/auth', () => ({ precisaDoSegundoFator: m.precisa }))
vi.mock('../src/lib/sessaoNoBoot', async (o) => ({
  ...(await o<typeof import('../src/lib/sessaoNoBoot')>()),
  haSessaoOuVoltaDoLogin: () => true,
}))
vi.mock('../src/lib/supabase', () => {
  const supabase = {
    auth: {
      getSession: async () => ({ data: { session: m.sessao } }),
      onAuthStateChange: (f: (e: string, s: unknown) => void) => {
        m.avisar = f
        return { data: { subscription: { unsubscribe() {} } } }
      },
    },
  }
  return { supabase, authRequired: true, carregarSupabase: async () => supabase, getAccessToken: async () => null }
})

import { useSessaoSupabase } from '../src/lib/estado/useSessaoSupabase'

beforeEach(() => {
  m.precisa.mockReset()
})

describe('o segundo fator antes do app', () => {
  it('espera a resposta, pede o código, e a renovação do token não volta a esperar', async () => {
    let responder!: (v: boolean) => void
    m.precisa.mockReturnValueOnce(new Promise<boolean>((ok) => (responder = ok)))
    const { result } = renderHook(() => useSessaoSupabase())
    await waitFor(() => expect(result.current.session).toBeTruthy())
    expect(result.current.conferindoSegundoFator).toBe(true)
    await act(async () => responder(true))
    expect(result.current.conferindoSegundoFator).toBe(false)
    expect(result.current.segundoFatorPendente).toBe(true)

    m.precisa.mockReturnValue(new Promise<boolean>(() => {}))
    act(() => m.avisar!('TOKEN_REFRESHED', { user: { id: 'u1' } }))
    expect(result.current.conferindoSegundoFator).toBe(false)
    // Outra conta é outra pergunta.
    act(() => m.avisar!('SIGNED_IN', { user: { id: 'u2' } }))
    expect(result.current.conferindoSegundoFator).toBe(true)
    expect(result.current.segundoFatorPendente).toBe(false)
  })
})
