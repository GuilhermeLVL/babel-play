// @vitest-environment jsdom
/**
 * A NUVEM DE VOZ E O LIVRO DA PESSOA (audiolivros 5.1, flag `audiolivros_nuvem`): com a flag ligada, nenhuma frase de
 * livro trazido sai do aparelho sem o consentimento POR LIVRO, e nunca no perfil protegido. O consentimento é dado da
 * CONTA (armazém por conta): o de uma conta não vale para outra no mesmo aparelho.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const identidade = vi.hoisted(() => ({ dono: 'conta-a' as string | null }))
vi.mock('../src/lib/identidade', () => ({
  donoDaIdentidade: () => identidade.dono,
  estadoDeIdentidade: () => 'conta',
}))
vi.mock('../src/components/voz/SeletorDeVoz', () => ({ default: () => <div data-testid="seletor-de-voz" /> }))

import { PainelDaNarracao } from '../src/components/views/leitor/BarraDoNarrador'
import { OPCOES_PADRAO_DA_NARRACAO } from '../src/core/leitura/estilosDeLeitura'
import { vozDaNarracao } from '../src/core/leitura/narracao'
import { decidirNuvemDoLivro, textoDoLivroPodeIrParaANuvem } from '../src/core/leitura/nuvemDoLivro'
import {
  consentirNuvemNoLivro,
  consentiuNuvemNoLivro,
  EVENTO_DO_CONSENTIMENTO_DA_NUVEM,
  revogarNuvemNoLivro,
} from '../src/lib/leitor/consentimentoDaNuvem'

const base = { origem: 'usuario', flagNuvemDoLivro: true, protegido: false, consentiuNesteLivro: false }

describe('decidirNuvemDoLivro', () => {
  it('livro trazido, flag ligada, adulto, sem consentimento: NADA vai à nuvem e se pergunta', () => {
    expect(decidirNuvemDoLivro(base)).toEqual({ permitido: false, situacao: 'pedir' })
  })

  it('com o consentimento deste livro, pode ir', () => {
    expect(decidirNuvemDoLivro({ ...base, consentiuNesteLivro: true })).toEqual({ permitido: true, situacao: 'dado' })
  })

  it('perfil protegido nunca manda livro trazido, nem com consentimento guardado', () => {
    expect(decidirNuvemDoLivro({ ...base, protegido: true, consentiuNesteLivro: true })).toEqual({
      permitido: false,
      situacao: 'nao-se-aplica',
    })
  })

  it('origem ausente ou desconhecida conta como livro da pessoa (falha para o lado seguro)', () => {
    for (const origem of [undefined, null, '', 'sessao', 'arquivo', 'qualquer-coisa']) {
      expect(textoDoLivroPodeIrParaANuvem({ ...base, origem })).toBe(false)
    }
  })

  it('livro do catálogo (domínio público) segue a regra de sempre, sem pergunta', () => {
    expect(decidirNuvemDoLivro({ ...base, origem: 'catalogo' })).toEqual({ permitido: true, situacao: 'nao-se-aplica' })
    expect(decidirNuvemDoLivro({ ...base, origem: 'catalogo', protegido: true }).permitido).toBe(true)
  })

  it('flag desligada: nada muda em relação a antes (a regra de sempre decide)', () => {
    expect(decidirNuvemDoLivro({ ...base, flagNuvemDoLivro: false })).toEqual({
      permitido: true,
      situacao: 'nao-se-aplica',
    })
  })

  it('sem o consentimento, o narrador fala com a voz do aparelho mesmo com plano, flag de voz e escolha', () => {
    const permitido = textoDoLivroPodeIrParaANuvem(base)
    expect(vozDaNarracao({ escolheuNuvem: true, temDireito: permitido, flagLigada: true })).toBe('aparelho')
    const consentido = textoDoLivroPodeIrParaANuvem({ ...base, consentiuNesteLivro: true })
    expect(vozDaNarracao({ escolheuNuvem: true, temDireito: consentido, flagLigada: true })).toBe('nuvem')
  })
})

describe('o consentimento guardado por livro e por conta', () => {
  beforeEach(() => {
    identidade.dono = 'conta-a'
    localStorage.clear()
  })

  it('começa sem consentimento; consentir vale só para aquele livro', () => {
    expect(consentiuNuvemNoLivro('meu-1')).toBe(false)
    expect(consentirNuvemNoLivro('meu-1', 1)).toBe(true)
    expect(consentiuNuvemNoLivro('meu-1')).toBe(true)
    expect(consentiuNuvemNoLivro('meu-2')).toBe(false)
  })

  it('o consentimento de uma conta NÃO vale para outra no mesmo aparelho', () => {
    consentirNuvemNoLivro('meu-1', 1)
    identidade.dono = 'conta-b'
    expect(consentiuNuvemNoLivro('meu-1')).toBe(false)
    identidade.dono = 'conta-a'
    expect(consentiuNuvemNoLivro('meu-1')).toBe(false) // o valor de outra conta foi apagado na leitura
  })

  it('sem dono conhecido (identidade carregando) não grava e ninguém consentiu', () => {
    identidade.dono = null
    expect(consentirNuvemNoLivro('meu-1')).toBe(false)
    expect(consentiuNuvemNoLivro('meu-1')).toBe(false)
  })

  it('"Manter no aparelho" revoga e avisa o leitor', () => {
    const ouvinte = vi.fn()
    window.addEventListener(EVENTO_DO_CONSENTIMENTO_DA_NUVEM, ouvinte)
    consentirNuvemNoLivro('meu-1')
    revogarNuvemNoLivro('meu-1')
    window.removeEventListener(EVENTO_DO_CONSENTIMENTO_DA_NUVEM, ouvinte)
    expect(consentiuNuvemNoLivro('meu-1')).toBe(false)
    expect(ouvinte).toHaveBeenCalledTimes(2)
  })

  it('valor corrompido no armazenamento vale como "ninguém consentiu"', () => {
    localStorage.setItem('frasy.audiolivros.nuvem-consentida', JSON.stringify({ dono: 'conta-a', valor: ['x'] }))
    expect(consentiuNuvemNoLivro('x')).toBe(false)
    localStorage.setItem('frasy.audiolivros.nuvem-consentida', '{lixo')
    expect(consentiuNuvemNoLivro('meu-1')).toBe(false)
  })
})

describe('o painel da narração e o consentimento', () => {
  afterEach(cleanup)
  const montar = (consentimentoDaNuvem?: Parameters<typeof PainelDaNarracao>[0]['consentimentoDaNuvem']) =>
    render(
      <PainelDaNarracao
        modo="original"
        seguir
        opcoes={OPCOES_PADRAO_DA_NARRACAO}
        narrador={null}
        idiomaDoLivro="pt"
        idiomaDaPessoa="pt"
        nuvem
        convite={false}
        aoModo={vi.fn()}
        aoSeguir={vi.fn()}
        aoEscolherVoz={vi.fn()}
        consentimentoDaNuvem={consentimentoDaNuvem}
      />,
    )

  it('pede com duas saídas iguais em peso e chama a que a pessoa tocou', () => {
    const aoUsar = vi.fn()
    const aoManter = vi.fn()
    montar({ situacao: 'pedir', aoUsar, aoManter })
    expect(screen.getByTestId('consentimento-da-nuvem').textContent).toContain('o livro não sai dele')
    fireEvent.click(screen.getByTestId('consentimento-manter'))
    expect(aoManter).toHaveBeenCalledTimes(1)
    expect(aoUsar).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('consentimento-usar'))
    expect(aoUsar).toHaveBeenCalledTimes(1)
  })

  it('liberado: mostra o estado e deixa voltar para o aparelho', () => {
    const aoManter = vi.fn()
    montar({ situacao: 'dado', aoUsar: vi.fn(), aoManter })
    expect(screen.getByTestId('consentimento-dado')).toBeTruthy()
    fireEvent.click(screen.getByTestId('consentimento-manter'))
    expect(aoManter).toHaveBeenCalled()
  })

  it('não se aplica (catálogo, flag desligada ou menor): nada aparece', () => {
    montar(undefined)
    expect(screen.queryByTestId('consentimento-da-nuvem')).toBeNull()
    expect(screen.queryByTestId('consentimento-dado')).toBeNull()
  })
})
