// @vitest-environment jsdom
/**
 * O CARTÃO "DO DIÁRIO" NO VERSO DA REVISÃO (openspec `diario-com-correcao-que-vira-cartao` 4.3): o verso leva o exemplo
 * corrigido e a dica (o que `pontoParaCartao` grava em `back`), e o selo "Do seu diário" aparece só no cartão com a etiqueta.
 */
import { cleanup, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { OrigemDoDiario } from '../src/components/views/revisao/enxuta/pecas'
import { ETIQUETA_DO_DIARIO, pontoParaCartao } from '../src/core/diario/pontoParaCartao'

afterEach(cleanup)

describe('OrigemDoDiario', () => {
  it('com a etiqueta do diário mostra o selo', () => {
    render(<OrigemDoDiario etiquetas={['café', ETIQUETA_DO_DIARIO]} />)
    expect(screen.getByTestId('origem-do-diario').textContent).toContain('Do seu diário')
  })

  it('sem a etiqueta, ou sem etiquetas, não renderiza nada', () => {
    const a = render(<OrigemDoDiario etiquetas={['viagem']} />)
    expect(a.container.innerHTML).toBe('')
    const b = render(<OrigemDoDiario />)
    expect(b.container.innerHTML).toBe('')
  })

  it('o verso do cartão do diário leva o exemplo corrigido e a dica', () => {
    const r = pontoParaCartao(
      { trecho: 'I goed', exemplo: 'I went', dica: 'passado irregular de go' } as never,
      'Yesterday I goed to the market.',
      'en',
    )
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.cartao.back).toBe('I went — passado irregular de go')
      expect(r.cartao.sentence).toBe('Yesterday I went to the market.')
    }
  })
})
