// @vitest-environment jsdom
/**
 * A BANDEIRA DO CARTÃO (openspec `cartoes` 3.6, flag `estudo_revisao_v2`): desligada, nada aparece; ligada, são sete cores,
 * tocar põe, tocar na mesma tira, e se o servidor não gravar a escolha volta ao que estava e o aviso diz.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mundo = vi.hoisted(() => ({ flag: true }))
vi.mock('../src/lib/flags', () => ({ useFlag: () => mundo.flag }))

const rede = vi.hoisted(() => ({ salvar: vi.fn() }))
vi.mock('../src/data/rotas/historicoDaPalavra', () => ({ salvarBandeiraDoCartao: rede.salvar }))

import BandeiraDoCartao from '../src/components/vocab/BandeiraDoCartao'

describe('BandeiraDoCartao', () => {
  beforeEach(() => {
    mundo.flag = true
    rede.salvar.mockReset()
  })
  afterEach(cleanup)

  it('flag desligada: não desenha nada', () => {
    mundo.flag = false
    const { container } = render(<BandeiraDoCartao cardId="c1" inicial={null} />)
    expect(container.innerHTML).toBe('')
  })

  it('ligada: sete cores com nome; tocar põe e tocar de novo tira', async () => {
    rede.salvar.mockResolvedValue(true)
    render(<BandeiraDoCartao cardId="c1" inicial={null} />)
    expect(screen.getAllByRole('button')).toHaveLength(7)
    const azul = screen.getByRole('button', { name: 'Azul' })
    expect(azul.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(azul)
    await waitFor(() => expect(azul.getAttribute('aria-pressed')).toBe('true'))
    expect(rede.salvar).toHaveBeenLastCalledWith('c1', 4)
    fireEvent.click(azul)
    await waitFor(() => expect(azul.getAttribute('aria-pressed')).toBe('false'))
    expect(rede.salvar).toHaveBeenLastCalledWith('c1', null)
  })

  it('o servidor não gravou: a escolha volta e o aviso aparece', async () => {
    rede.salvar.mockResolvedValue(false)
    render(<BandeiraDoCartao cardId="c1" inicial={2} />)
    const verde = screen.getByRole('button', { name: 'Verde' })
    fireEvent.click(verde)
    expect((await screen.findByRole('status')).textContent).toBe('Não deu para salvar a bandeira agora.')
    expect(verde.getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: 'Laranja' }).getAttribute('aria-pressed')).toBe('true')
  })
})
