// @vitest-environment jsdom
/**
 * A OFERTA DO PREMIADO `minutos-20` (openspec `economia-de-uso`, 3.3; decisões de 29/11/2026): "veja um anúncio e ganhe mais 20 min
 * de Ao vivo hoje", no painel do modo leve e no Início do Grátis. Escolha, nunca pressão: some quando a política nega, quando as flags
 * estão desligadas e quando os 3 do dia acabaram.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const DIA = 24 * 60 * 60_000

const mundo = vi.hoisted(() => ({
  flags: new Set<string>(),
  protegido: false,
  captura: false,
  restantes: 3,
}))

vi.mock('../src/lib/flags', () => ({ useFlag: (c: string) => mundo.flags.has(c) }))
vi.mock('../src/lib/flagsCache', () => ({ flagLigada: (c: string) => mundo.flags.has(c) }))
vi.mock('../src/lib/entitlements', () => ({
  getEntitlements: () => ({ plan: 'free', semAnuncios: false, teste: null, contaCriadaEm: Date.now() - 10 * DIA }),
  onPlanChange: () => () => undefined,
}))
vi.mock('../src/lib/protecaoDoMenor', () => ({
  perfilProtegido: () => mundo.protegido,
  aoMudarProtecao: () => () => undefined,
}))
vi.mock('../src/lib/dispositivo/telaNovaDoQuest', () => ({ noHeadset: () => false }))
vi.mock('../src/lib/edicaoEstatica', () => ({ edicaoEstatica: () => false }))
vi.mock('../src/lib/sessaoDeCaptura', () => ({ capturaAtiva: () => mundo.captura }))
vi.mock('../src/lib/preferencias', () => ({
  usePreferencias: () => ({ consentimentos: { anuncios: true } }),
  lerPreferencias: () => ({ consentimentos: { anuncios: true }, registroDeConsentimentos: [] }),
}))
vi.mock('../src/data/rotas/anuncios', () => ({
  concluirPremiado: vi.fn(),
  minutosGanhosHoje: vi.fn(async () => ({
    ok: true as const,
    minutos: (3 - mundo.restantes) * 20,
    exibicoes: 3 - mundo.restantes,
    restantes: mundo.restantes,
  })),
}))

const { default: Oferta } = await import('../src/components/anuncios/OfertaDeMinutosPremiados')
const { registrarProvedorDeAnuncios } = await import('../src/lib/anuncios/provedor')
const { _reiniciarComunsDoDia } = await import('../src/lib/anuncios/comunsDoDia')

const PROVEDOR = {
  id: 'teste',
  Espaco: ({ espaco }: { espaco: string }) => <div data-testid="anuncio-de-teste" data-espaco={espaco} />,
}

const montar = async () => {
  render(<Oferta />)
  await act(async () => {
    await Promise.resolve()
  })
}

beforeEach(() => {
  _reiniciarComunsDoDia()
  Object.assign(mundo, { protegido: false, captura: false, restantes: 3 })
  mundo.flags = new Set(['anuncios', 'premiado_minutos', 'minutos_ao_vivo'])
  registrarProvedorDeAnuncios(PROVEDOR as never)
  document.body.removeAttribute('data-jogo-ativo')
  document.body.removeAttribute('data-revisao-ativa')
})
afterEach(() => {
  cleanup()
  registrarProvedorDeAnuncios(null)
})

describe('OfertaDeMinutosPremiados', () => {
  it('adulto do Grátis com tudo ligado: o convite e o espaço `minutos-20`', async () => {
    await montar()
    expect(screen.getByTestId('oferta-de-minutos-premiados')).toBeTruthy()
    expect(screen.getByTestId('anuncio-de-teste').getAttribute('data-espaco')).toBe('minutos-20')
    expect(screen.getByText(/ganhe mais 20 min de Ao vivo hoje\. É opcional\./)).toBeTruthy()
  })

  it.each([['premiado_minutos'], ['minutos_ao_vivo'], ['anuncios']])('flag `%s` desligada: nada', async (flag) => {
    mundo.flags.delete(flag)
    await montar()
    expect(screen.queryByTestId('oferta-de-minutos-premiados')).toBeNull()
    expect(screen.queryByTestId('anuncio-de-teste')).toBeNull()
  })

  it('perfil protegido: nada', async () => {
    mundo.protegido = true
    await montar()
    expect(screen.queryByTestId('oferta-de-minutos-premiados')).toBeNull()
  })

  it('captura ativa ou revisão em curso: nada', async () => {
    mundo.captura = true
    await montar()
    expect(screen.queryByTestId('oferta-de-minutos-premiados')).toBeNull()
    cleanup()
    mundo.captura = false
    document.body.setAttribute('data-revisao-ativa', '1')
    await montar()
    expect(screen.queryByTestId('oferta-de-minutos-premiados')).toBeNull()
  })

  it('os 3 do dia já usados (o servidor conta): nada', async () => {
    mundo.restantes = 0
    await montar()
    expect(screen.queryByTestId('oferta-de-minutos-premiados')).toBeNull()
  })

  it('sem provedor: nada', async () => {
    registrarProvedorDeAnuncios(null)
    await montar()
    expect(screen.queryByTestId('oferta-de-minutos-premiados')).toBeNull()
  })
})
