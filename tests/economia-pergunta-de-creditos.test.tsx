// @vitest-environment jsdom
/**
 * A PERGUNTA ÚNICA DOS CRÉDITOS (openspec `economia-de-uso`, 2.8): só aparece depois de o servidor pedir (402 com
 * `detalhes.perguntarPermissaoDeCreditos`) e só com `creditos_de_uso` ligada; cada resposta é gravada e a pergunta some; "responder
 * depois" não grava nada (nada é gasto sem consentimento); sem a flag nada aparece.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const gravar = vi.fn(async (_p: boolean) => true)
let ligada = true

vi.mock('../src/lib/flags', () => ({ useFlag: () => ligada }))
vi.mock('../src/data/rotas/minutosAoVivo', () => ({ gravarPermissaoDeCreditos: (p: boolean) => gravar(p) }))
vi.mock('../src/lib/i18n', () => ({ t: (s: string) => s }))

import PerguntaDeCreditos from '../src/components/views/captura/PerguntaDeCreditos'
import { _esquecerPerguntaDeCreditos, registrarPerguntaDeCreditos } from '../src/lib/perguntaDeCreditos'

const corpoComPergunta = { code: 'quota_exceeded', detalhes: { perguntarPermissaoDeCreditos: true } }

beforeEach(() => {
  ligada = true
  gravar.mockClear()
  _esquecerPerguntaDeCreditos()
})
afterEach(() => cleanup())

describe('registrar a pergunta', () => {
  it('só o 402 com a dica do servidor conta; o resto é ignorado', () => {
    expect(registrarPerguntaDeCreditos(429, corpoComPergunta)).toBe(false)
    expect(registrarPerguntaDeCreditos(402, { code: 'quota_exceeded' })).toBe(false)
    expect(registrarPerguntaDeCreditos(402, { detalhes: { perguntarPermissaoDeCreditos: false } })).toBe(false)
    expect(registrarPerguntaDeCreditos(402, null)).toBe(false)
    expect(registrarPerguntaDeCreditos(402, corpoComPergunta)).toBe(true)
    expect(registrarPerguntaDeCreditos(402, corpoComPergunta)).toBe(false)
  })
})

describe('a tela', () => {
  it('não aparece antes de o servidor pedir', () => {
    render(<PerguntaDeCreditos />)
    expect(screen.queryByTestId('pergunta-de-creditos')).toBeNull()
  })

  it('aparece quando o servidor pede e "usar" grava true e some', async () => {
    render(<PerguntaDeCreditos />)
    act(() => void registrarPerguntaDeCreditos(402, corpoComPergunta))
    expect(screen.getByTestId('pergunta-de-creditos')).toBeTruthy()
    await act(async () => fireEvent.click(screen.getByText('Usar meus créditos')))
    expect(gravar).toHaveBeenCalledWith(true)
    expect(screen.queryByTestId('pergunta-de-creditos')).toBeNull()
  })

  it('"não usar" grava false e some; "responder depois" não grava nada', async () => {
    render(<PerguntaDeCreditos />)
    act(() => void registrarPerguntaDeCreditos(402, corpoComPergunta))
    await act(async () => fireEvent.click(screen.getByText('Não usar')))
    expect(gravar).toHaveBeenCalledWith(false)
    expect(screen.queryByTestId('pergunta-de-creditos')).toBeNull()

    act(() => void registrarPerguntaDeCreditos(402, corpoComPergunta))
    gravar.mockClear()
    await act(async () => fireEvent.click(screen.getByText('Responder depois')))
    expect(gravar).not.toHaveBeenCalled()
    expect(screen.queryByTestId('pergunta-de-creditos')).toBeNull()
  })

  it('sem a flag não aparece, mesmo com a pergunta pendente', () => {
    ligada = false
    render(<PerguntaDeCreditos />)
    act(() => void registrarPerguntaDeCreditos(402, corpoComPergunta))
    expect(screen.queryByTestId('pergunta-de-creditos')).toBeNull()
  })

  it('o servidor não gravou: a pergunta fica e avisa, sem gastar nada', async () => {
    gravar.mockResolvedValueOnce(false)
    render(<PerguntaDeCreditos />)
    act(() => void registrarPerguntaDeCreditos(402, corpoComPergunta))
    await act(async () => fireEvent.click(screen.getByText('Usar meus créditos')))
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.getByTestId('pergunta-de-creditos')).toBeTruthy()
  })
})
