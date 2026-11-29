// @vitest-environment jsdom
/**
 * A FOLHA DA SAÍDA PARA A CHAMADA (`interprete-conversa-virtual`, 3.2): com `enumerateDevices` simulado, com e sem
 * "CABLE"/"BlackHole". O teste de som nunca é presumido: "Usar esta saída" só habilita depois do "Sim, ouviram".
 * A chave `virtualSaida` desligada não mostra o botão na folha da conversa virtual.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import FolhaDaConversaVirtual from '../src/components/views/captura/interprete/FolhaDaConversaVirtual'
import FolhaDaSaidaParaChamada from '../src/components/views/captura/interprete/FolhaDaSaidaParaChamada'
import { gravarSaidaParaChamada } from '../src/lib/captura/testesDoInterprete'
import type { SaidaParaChamada } from '../src/lib/voz/saidaParaChamada'

function simularDispositivos(saidas: Array<{ deviceId: string; label: string }>) {
  const enumerateDevices = vi.fn(async () => saidas.map((s) => ({ ...s, kind: 'audiooutput' })))
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { enumerateDevices, addEventListener: vi.fn(), removeEventListener: vi.fn() },
  })
}

function saidaFalsa(sobre: Partial<SaidaParaChamada> = {}): SaidaParaChamada {
  return {
    suportada: () => true,
    dispositivo: () => '',
    escolher: vi.fn(async () => true),
    tocarTom: vi.fn(async () => true),
    tocarPcm: vi.fn(async () => true),
    tocarBytes: vi.fn(async () => true),
    parar: vi.fn(),
    aoMudarAsSaidas: vi.fn(),
    encerrar: vi.fn(async () => {}),
    ...sobre,
  }
}

beforeEach(() => {
  // jsdom não implementa <dialog>.showModal/close.
  HTMLDialogElement.prototype.showModal ??= function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close ??= function () {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('FolhaDaSaidaParaChamada', () => {
  it('com "CABLE Input": sugere o cabo, testa e só habilita depois do "Sim, ouviram"', async () => {
    simularDispositivos([
      { deviceId: 'fone', label: 'Fones (Realtek)' },
      { deviceId: 'cabo', label: 'CABLE Input (VB-Audio Virtual Cable)' },
    ])
    const saida = saidaFalsa()
    const aoConfirmar = vi.fn()
    render(<FolhaDaSaidaParaChamada aoConfirmar={aoConfirmar} aoFechar={() => {}} criarSaida={() => saida} />)

    const escolha = (await screen.findByTestId('saida-escolhida')) as HTMLSelectElement
    await waitFor(() => expect(escolha.value).toBe('cabo'))
    expect((screen.getByTestId('saida-usar') as HTMLButtonElement).disabled).toBe(true)

    await waitFor(() => expect((screen.getByTestId('saida-testar') as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByTestId('saida-testar'))
    await screen.findByTestId('saida-pergunta')
    expect(saida.escolher).toHaveBeenCalledWith('cabo')
    expect(saida.tocarTom).toHaveBeenCalled()
    // Tocar não é confirmar: ainda não dá para usar.
    expect((screen.getByTestId('saida-usar') as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(screen.getByTestId('saida-nao-ouviu'))
    expect((screen.getByTestId('saida-usar') as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(screen.getByTestId('saida-ouviu'))
    expect((screen.getByTestId('saida-usar') as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(screen.getByTestId('saida-usar'))
    expect(aoConfirmar).toHaveBeenCalledWith('cabo')
  })

  it('com "BlackHole 2ch" (macOS) também detecta', async () => {
    simularDispositivos([
      { deviceId: 'alto', label: 'MacBook Pro Speakers' },
      { deviceId: 'bh', label: 'BlackHole 2ch' },
    ])
    render(<FolhaDaSaidaParaChamada aoConfirmar={() => {}} aoFechar={() => {}} criarSaida={() => saidaFalsa()} />)
    const escolha = (await screen.findByTestId('saida-escolhida')) as HTMLSelectElement
    await waitFor(() => expect(escolha.value).toBe('bh'))
  })

  it('sem cabo: mostra o guia de instalação e não oferece o teste', async () => {
    simularDispositivos([{ deviceId: 'fone', label: 'Fones (Realtek)' }])
    render(<FolhaDaSaidaParaChamada aoConfirmar={() => {}} aoFechar={() => {}} criarSaida={() => saidaFalsa()} />)
    expect((await screen.findByTestId('saida-sem-cabo')).textContent).toContain('VB-Cable')
    expect(screen.queryByTestId('saida-testar')).toBeNull()
    expect((screen.getByTestId('saida-usar') as HTMLButtonElement).disabled).toBe(true)
  })

  it('sem rótulos (microfone não liberado): diz isso, em vez de "não achei"', async () => {
    simularDispositivos([{ deviceId: 'a', label: '' }])
    render(<FolhaDaSaidaParaChamada aoConfirmar={() => {}} aoFechar={() => {}} criarSaida={() => saidaFalsa()} />)
    expect((await screen.findByTestId('saida-sem-cabo')).textContent).toMatch(/liberar o microfone/i)
  })

  it('navegador sem setSinkId: explica que é só Chrome ou Edge', async () => {
    simularDispositivos([{ deviceId: 'cabo', label: 'CABLE Input (VB-Audio Virtual Cable)' }])
    render(
      <FolhaDaSaidaParaChamada
        aoConfirmar={() => {}}
        aoFechar={() => {}}
        criarSaida={() => saidaFalsa({ suportada: () => false })}
      />,
    )
    expect(await screen.findByTestId('saida-sem-suporte')).toBeTruthy()
  })

  it('teste que falha ao tocar avisa e segue sem confirmar', async () => {
    simularDispositivos([{ deviceId: 'cabo', label: 'CABLE Input (VB-Audio Virtual Cable)' }])
    const saida = saidaFalsa({ tocarTom: vi.fn(async () => false) })
    render(<FolhaDaSaidaParaChamada aoConfirmar={() => {}} aoFechar={() => {}} criarSaida={() => saida} />)
    await waitFor(() => expect((screen.getByTestId('saida-escolhida') as HTMLSelectElement).value).toBe('cabo'))
    await waitFor(() => expect((screen.getByTestId('saida-testar') as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByTestId('saida-testar'))
    expect(await screen.findByTestId('saida-falhou')).toBeTruthy()
    expect((screen.getByTestId('saida-usar') as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('chave virtualSaida na folha da conversa virtual', () => {
  it('desligada (padrão): o botão do guia não aparece', () => {
    render(<FolhaDaConversaVirtual aoComecar={() => {}} aoFechar={() => {}} />)
    expect(screen.queryByTestId('abrir-saida-para-chamada')).toBeNull()
  })

  it('ligada: o botão aparece', () => {
    gravarSaidaParaChamada(true)
    render(<FolhaDaConversaVirtual aoComecar={() => {}} aoFechar={() => {}} />)
    expect(screen.getByTestId('abrir-saida-para-chamada')).toBeTruthy()
  })
})
