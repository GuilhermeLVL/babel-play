// @vitest-environment jsdom
/**
 * O PAINEL DO MODO LEVE (openspec `economia-de-uso`, 2.6; `design.md` D2 e D11): três saídas, nesta ordem (esperar, ganhar
 * estudando, créditos). O perfil protegido vê só esperar e a dica de estudo: sem crédito, sem preço, sem plano e sem minutos.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { AoVivoNaTela } from '../src/lib/minutosAoVivo/useMinutosAoVivo'

const mundo = vi.hoisted(() => ({ creditos: false }))
vi.mock('../src/lib/flags', () => ({ useFlag: () => mundo.creditos }))

const { default: PainelDoModoLeve } = await import('../src/components/views/captura/PainelDoModoLeve')

const ao = (o: Partial<AoVivoNaTela> = {}): AoVivoNaTela => ({
  ligada: true,
  modoLeve: true,
  saldo: { semTeto: false, tetoMin: 180, usadoMin: 180, restanteMin: 0, noTeto: true },
  renovaEm: Date.now() + 3_600_000,
  protegido: false,
  ganhosAtivos: true,
  proximo: { tipo: 'meta', faltam: 2 },
  ...o,
})

afterEach(cleanup)

describe('o adulto', () => {
  it('vê as três saídas, nesta ordem: esperar, ganhar estudando, créditos', () => {
    mundo.creditos = true
    render(<PainelDoModoLeve ao={ao()} />)
    const itens = [...screen.getByTestId('painel-do-modo-leve').querySelectorAll('li')].map((li) => li.dataset.testid)
    expect(itens).toEqual(['saida-esperar', 'saida-estudar', 'saida-creditos'])
    expect(screen.getByTestId('painel-do-modo-leve').textContent).toMatch(/3 h de Ao vivo/)
    expect(screen.getByTestId('painel-do-modo-leve').textContent).toMatch(/tocar na frase/)
    expect(screen.getByTestId('saida-esperar').textContent).toMatch(/amanhã, às 0h/)
    expect(screen.getByTestId('saida-estudar').textContent).toMatch(/meta do dia rende mais 30 min/)
  })

  it('sem `creditos_de_uso`, a terceira saída não existe', () => {
    mundo.creditos = false
    render(<PainelDoModoLeve ao={ao()} />)
    expect(screen.queryByTestId('saida-creditos')).toBeNull()
  })

  it('sem `ganhos_por_estudo`, "ganhar estudando" vira só a dica de estudo, sem prometer minutos', () => {
    mundo.creditos = false
    render(<PainelDoModoLeve ao={ao({ ganhosAtivos: false, proximo: null })} />)
    expect(screen.getByTestId('saida-estudar').textContent).toMatch(/sem limite/)
    expect(screen.getByTestId('saida-estudar').textContent).not.toMatch(/rende mais/)
  })

  it('diz o que falta para o próximo ganho, de cada tipo', () => {
    mundo.creditos = false
    for (const [proximo, texto] of [
      [{ tipo: 'rodada', faltam: 1 }, /80% de acerto rende mais 10 min/],
      [{ tipo: 'revisoes', faltam: 7 }, /7 revisões certas rendem 5 min/],
      [null, /já chegaram ao máximo/],
    ] as const) {
      render(<PainelDoModoLeve ao={ao({ proximo })} />)
      expect(screen.getByTestId('saida-estudar').textContent).toMatch(texto)
      cleanup()
    }
  })
})

describe('o perfil protegido', () => {
  it('só esperar e estudar: sem crédito, sem preço, sem plano e sem minutos ganhos (mesmo com a flag de créditos ligada)', () => {
    mundo.creditos = true
    render(<PainelDoModoLeve ao={ao({ protegido: true, ganhosAtivos: true })} />)
    const painel = screen.getByTestId('painel-do-modo-leve')
    expect([...painel.querySelectorAll('li')].map((li) => li.dataset.testid)).toEqual([
      'saida-esperar',
      'saida-estudar',
    ])
    expect(painel.textContent).toMatch(/toque na frase para ver a tradução/)
    expect(painel.textContent).not.toMatch(
      /R\$|plano|crédito|assin|preço|upgrade|compr|rende mais|min de Ao vivo a mais/i,
    )
    expect(screen.getByTestId('saida-estudar').textContent).toMatch(/sem limite/)
  })
})

describe('fora do modo leve', () => {
  it('não desenha nada', () => {
    render(<PainelDoModoLeve ao={ao({ modoLeve: false })} />)
    expect(screen.queryByTestId('painel-do-modo-leve')).toBeNull()
  })
})
