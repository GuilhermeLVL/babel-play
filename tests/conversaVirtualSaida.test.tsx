// @vitest-environment jsdom
/**
 * A SAÍDA PARA A CHAMADA NA CONVERSA VIRTUAL (`interprete-conversa-virtual` 3.3 e 3.4): com a chave `babel.interprete.virtualSaida`
 * desligada, o módulo da leitura NEM É CARREGADO (chunk sob demanda); ligada e com saída confirmada, a tradução de "Você" vai à
 * leitura da chamada; sem voz natural, o aviso aparece e a conversa segue só com legenda.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const leitura = vi.hoisted(() => ({
  carregou: 0,
  ler: vi.fn(() => 'chamada' as const),
  parar: vi.fn(),
  encerrar: vi.fn(async () => {}),
  opcoes: null as null | { ouvirAqui?: () => boolean; deviceId: string },
}))
vi.mock('../src/lib/voz/leituraParaChamada', () => {
  leitura.carregou++
  return {
    criarLeituraParaChamada: (o: { ouvirAqui?: () => boolean; deviceId: string }) => {
      leitura.opcoes = o
      return { ler: leitura.ler, parar: leitura.parar, encerrar: leitura.encerrar, naChamada: () => true }
    },
  }
})
vi.mock('../src/lib/tts', async (original) => {
  const real = await original<typeof import('../src/lib/tts')>()
  const nativeTts = { speak: () => {}, cancel: () => {}, isSpeaking: () => false }
  return { ...real, nativeTts, motorDaFala: () => nativeTts }
})

import ConversaVirtual from '../src/components/views/captura/interprete/ConversaVirtual'
import type { PonteDoInterprete } from '../src/lib/captura/controleDoInterprete'
import { gravarSaidaParaChamada } from '../src/lib/captura/testesDoInterprete'
import { mudarEstadoDaTela } from '../src/lib/polimento/interprete'
import { prepararDialogoNoJsdom } from './_dialogoNoJsdom'

prepararDialogoNoJsdom()

beforeEach(() => {
  leitura.carregou = 0
  leitura.ler.mockClear()
  leitura.parar.mockClear()
  leitura.encerrar.mockClear()
  leitura.opcoes = null
  localStorage.clear()
  mudarEstadoDaTela({ emCurso: false, trocados: false, folhaVirtual: false, depois: null })
})
afterEach(() => cleanup())

const final = (segId: string, texto: string, para = 'en') => ({
  segId,
  original: 'x',
  resultado: 'traduzida' as const,
  traducao: texto,
  de: 'pt',
  para,
  aproximada: false,
  falada: true,
})

function montar(extra: Partial<React.ComponentProps<typeof ConversaVirtual>>) {
  const ponte: { atual: PonteDoInterprete | null } = { atual: null }
  render(
    <ConversaVirtual
      idiomas={{ meu: 'pt-BR', outro: 'en-US' }}
      falas={[]}
      registrarPonte={(p) => {
        ponte.atual = p
      }}
      fontes={{ sistemaAtivo: () => true, microfoneAtivo: () => true }}
      abrirSistema={() => {}}
      alternarMicrofone={() => {}}
      vozNaturalDisponivel={false}
      aoSair={() => {}}
      {...extra}
    />,
  )
  return ponte
}

describe('chave desligada: o módulo nem é carregado', () => {
  it('com saída confirmada mas a chave desligada, nada é importado e a leitura da chamada não existe', async () => {
    const ponte = montar({ saidaParaChamada: 'cabo', vozNaturalDisponivel: true })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30))
    })
    expect(leitura.carregou).toBe(0)
    act(() => ponte.atual!.aoTraduzirFinal(final('mic-1', 'Where is it?')))
    expect(leitura.ler).not.toHaveBeenCalled()
  })

  it('sem saída confirmada (chave ligada), também não carrega', async () => {
    gravarSaidaParaChamada(true)
    montar({ vozNaturalDisponivel: true })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30))
    })
    expect(leitura.carregou).toBe(0)
  })
})

describe('chave ligada e saída confirmada', () => {
  beforeEach(() => gravarSaidaParaChamada(true))

  it('a tradução da fala de "Você" vai à leitura da chamada, com o idioma da outra pessoa; a de "Eles" não', async () => {
    const ponte = montar({ saidaParaChamada: 'cabo', vozNaturalDisponivel: true })
    await waitFor(() => expect(leitura.opcoes?.deviceId).toBe('cabo'))
    act(() => ponte.atual!.aoTraduzirFinal(final('mic-1', 'Where is the station?', 'en')))
    expect(leitura.ler).toHaveBeenCalledWith({ id: 'mic-1', texto: 'Where is the station?', lang: 'en-US' })
    leitura.ler.mockClear()
    act(() => ponte.atual!.aoTraduzirFinal(final('sys-1', 'Onde fica a estação?', 'pt')))
    expect(leitura.ler).not.toHaveBeenCalled()
  })

  it('fala sem tradução não é lida; "ouvir também aqui" nasce desligado e o botão o liga', async () => {
    const ponte = montar({ saidaParaChamada: 'cabo', vozNaturalDisponivel: true })
    await waitFor(() => expect(leitura.opcoes).not.toBeNull())
    act(() =>
      ponte.atual!.aoTraduzirFinal({ ...final('mic-2', ''), resultado: 'sem-traducao' as unknown as 'traduzida' }),
    )
    expect(leitura.ler).not.toHaveBeenCalled()
    expect(leitura.opcoes!.ouvirAqui!()).toBe(false)
    const botao = screen.getByRole('button', { name: 'Ouvir também aqui a tradução enviada à chamada' })
    act(() => botao.click())
    expect(leitura.opcoes!.ouvirAqui!()).toBe(true)
  })

  it('sem voz natural (só a do aparelho): o aviso aparece, nada é carregado e a conversa segue só com legenda', async () => {
    const ponte = montar({ saidaParaChamada: 'cabo', vozNaturalDisponivel: false })
    expect(
      screen.getByText('A voz do aparelho não pode ser enviada à chamada. A conversa segue só com legenda.'),
    ).toBeTruthy()
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30))
    })
    expect(leitura.carregou).toBe(0)
    act(() => ponte.atual!.aoTraduzirFinal(final('mic-1', 'Hello')))
    expect(leitura.ler).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Ouvir também aqui a tradução enviada à chamada' })).toBeNull()
  })

  it('ao sair, a leitura é encerrada', async () => {
    montar({ saidaParaChamada: 'cabo', vozNaturalDisponivel: true })
    await waitFor(() => expect(leitura.opcoes).not.toBeNull())
    cleanup()
    expect(leitura.encerrar).toHaveBeenCalled()
  })
})
