// @vitest-environment jsdom
/**
 * A LEGENDA V2 PREMIUM (openspec `legenda-flutuante-v2`, flag `legenda_flutuante_v2`): os MODOS pelo formato da janela (faixa,
 * alto, compacto, médio, completo), a fala que não some antes de dar para ler (tempo de leitura, mouse por cima segura, ← e →),
 * o HISTÓRICO DA SESSÃO (busca, copiar, só no aparelho, apagado com a sessão) e o TEMA (do app, claro, escuro), lembrado num
 * armazém por conta.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import LegendaEstudo from '../src/components/views/captura/legendas/LegendaEstudo'
import type { LegendaAoVivo } from '../src/components/views/captura/legendas/LinhaDaLegenda'
import {
  ATRASO_MAXIMO,
  controlesDoTopo,
  falaCombina,
  letraDaFaixa,
  linhasDaFaixa,
  MAX_CONTROLES_A_VISTA,
  modoDaJanela,
  proximaExibicao,
  segundosSemSom,
  tamanhoDoModo,
  tempoDeLeitura,
} from '../src/core/legendas/legendaEstudo'
import { CHAVE_DO_DONO, CONJUNTOS, EVENTO_DE_ARMAZENS_LIMPOS } from '../src/lib/armazensDoAparelhoDaConta'
import {
  _reiniciarHistoricoParaTestes,
  CHAVE_DO_HISTORICO,
  lerHistorico,
  limparHistorico,
  registrarNoHistorico,
  VALIDADE_DO_HISTORICO_MS,
} from '../src/lib/legendas/historicoDaSessao'
import {
  CHAVE_DA_LEGENDA_ESTUDO,
  lerPreferenciasDaLegendaEstudo,
} from '../src/lib/legendas/preferenciasDaLegendaEstudo'

const fala = (id: string, original: string, traducao = '', extra: Partial<LegendaAoVivo> = {}): LegendaAoVivo => ({
  id,
  quem: 'Outros',
  original,
  traducao,
  lado: 'eles',
  lang: 'en',
  ...extra,
})

const FALAS: LegendaAoVivo[] = [
  fala('1', 'Did you see the final round last night?', 'Você viu a rodada final ontem à noite?'),
  fala('2', 'Yeah, the last goal was unbelievable.', 'Sim, o último gol foi inacreditável.'),
  fala('3', 'We should watch the next match together.', 'A gente devia assistir ao próximo jogo junto.'),
]

function tamanhoDaCaixa(largura: number, altura: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ width: largura, height: altura, top: 0, left: 0, right: largura, bottom: altura, x: 0, y: 0 }) as DOMRect,
  )
}

beforeEach(() => {
  localStorage.clear()
  _reiniciarHistoricoParaTestes()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('modos pelo formato da janela', () => {
  it('faixa (baixa e larga), alto (retrato), compacto, médio e completo', () => {
    expect(modoDaJanela({ largura: 1200, altura: 90 })).toBe('faixa')
    expect(modoDaJanela({ largura: 800, altura: 60 })).toBe('faixa')
    expect(modoDaJanela({ largura: 1100, altura: 180 })).toBe('faixa')
    expect(modoDaJanela({ largura: 360, altura: 640 })).toBe('alto')
    expect(modoDaJanela({ largura: 320, altura: 180 })).toBe('compacto')
    expect(modoDaJanela({ largura: 480, altura: 270 })).toBe('medio')
    expect(modoDaJanela({ largura: 640, altura: 360 })).toBe('completo')
    expect(modoDaJanela(null)).toBe('medio')
    expect(modoDaJanela({ largura: 1200, altura: 90 }, true)).toBe('medio')
    /* O alto é a lista inteira (nunca a de duas falas) e não passa de quatro controles. */
    expect(tamanhoDoModo('alto')).toBe('M')
    expect(controlesDoTopo(tamanhoDoModo('completo')).length).toBeLessThanOrEqual(MAX_CONTROLES_A_VISTA)
    expect(controlesDoTopo('G')).toContain('historico')
  })

  it('na faixa, original e tradução numa linha cada se couber; senão só a tradução; a letra cabe na altura', () => {
    expect(linhasDaFaixa(90, 'os-dois')).toEqual(['original', 'traducao'])
    expect(linhasDaFaixa(60, 'os-dois')).toEqual(['traducao'])
    expect(linhasDaFaixa(60, 'original')).toEqual(['original'])
    for (const [altura, linhas] of [
      [60, 1],
      [90, 2],
      [120, 2],
    ] as const) {
      const px = letraDaFaixa(altura, linhas, 1.5)
      expect(px * 1.25 * linhas).toBeLessThanOrEqual(altura - 14 + 0.5)
      expect(px).toBeGreaterThanOrEqual(14)
    }
    expect(letraDaFaixa(90, 2, 1)).toBeGreaterThan(20)
  })
})

describe('a fala não some antes de dar para ler', () => {
  const fila = [
    { id: 'a', final: true, texto: 'A short one.', mudouEm: 0 },
    { id: 'b', final: false, texto: 'And the next', mudouEm: 0 },
  ]
  it('tempo de leitura proporcional ao texto, entre 2 s e 9 s', () => {
    expect(tempoDeLeitura('Oi')).toBe(2000)
    expect(tempoDeLeitura('x'.repeat(60))).toBe(1500 + 60 * 55)
    expect(tempoDeLeitura('x'.repeat(500))).toBe(9000)
  })
  it('só cede o lugar depois do tempo de leitura; segurando (mouse por cima), não troca', () => {
    const atual = { id: 'a', desde: 1000 }
    expect(proximaExibicao(fila, atual, 1000 + 1500)).toBe(atual)
    expect(proximaExibicao(fila, atual, 1000 + 2500, true)).toBe(atual)
    expect(proximaExibicao(fila, atual, 1000 + 2500).id).toBe('b')
    /* A tradução que chegou depois reinicia a conta. */
    const comTraducaoTardia = [{ ...fila[0], mudouEm: 2500 }, fila[1]]
    expect(proximaExibicao(comTraducaoTardia, atual, 3500).id).toBe('a')
  })
  it('com atraso demais, pula para a penúltima (as que ficaram para trás estão no histórico)', () => {
    const longa = Array.from({ length: ATRASO_MAXIMO + 4 }, (_, i) => ({
      id: String(i),
      final: true,
      texto: 'x',
      mudouEm: 0,
    }))
    expect(proximaExibicao(longa, { id: '0', desde: 0 }, 60_000).id).toBe(String(longa.length - 2))
  })
  it('"Sem som há N s" só a partir de 30 s, de 10 em 10', () => {
    expect(segundosSemSom(29_000)).toBeNull()
    expect(segundosSemSom(31_000)).toBe(30)
    expect(segundosSemSom(47_000)).toBe(40)
  })
})

describe('histórico da sessão: só no aparelho, apagado com a sessão', () => {
  it('a busca ignora acento e caixa, no original e na tradução', () => {
    expect(falaCombina({ original: 'Earlier', traducao: 'Mais cedo hoje de manhã' }, 'MANHA')).toBe(true)
    expect(falaCombina({ original: 'Earlier', traducao: 'Mais cedo' }, 'noite')).toBe(false)
    expect(falaCombina({ original: 'Anything' }, '  ')).toBe(true)
  })

  it('guarda as falas fechadas (com a tradução que chega depois), nunca o parcial, com o dono delas', () => {
    vi.useFakeTimers()
    localStorage.setItem(CHAVE_DO_DONO, 'conta-a')
    registrarNoHistorico([fala('1', 'Hello there'), fala('2', 'Still talk', '', { parcial: true })])
    registrarNoHistorico([fala('1', 'Hello there', 'Olá')])
    expect(lerHistorico().map((f) => [f.id, f.traducao])).toEqual([['1', 'Olá']])
    vi.advanceTimersByTime(1000)
    const guardado = JSON.parse(localStorage.getItem(CHAVE_DO_HISTORICO)!)
    expect(guardado.falas).toHaveLength(1)
    expect(guardado.dono).toBe('conta-a')
    limparHistorico()
    expect(lerHistorico()).toEqual([])
    expect(localStorage.getItem(CHAVE_DO_HISTORICO)).toBeNull()
  })

  it('TROCA DE CONTA com a gravação pendente: o relógio não regrava a conversa da anterior, e a memória esquece', () => {
    vi.useFakeTimers()
    localStorage.setItem(CHAVE_DO_DONO, 'conta-a')
    registrarNoHistorico([fala('1', 'Conversa da A', 'Da A')])
    /* A guarda apagou o conjunto e marcou a conta B (sem o evento chegar a este módulo ainda). */
    localStorage.removeItem(CHAVE_DO_HISTORICO)
    localStorage.setItem(CHAVE_DO_DONO, 'conta-b')
    vi.advanceTimersByTime(1000)
    expect(localStorage.getItem(CHAVE_DO_HISTORICO)).toBeNull()
    expect(lerHistorico()).toEqual([])
  })

  it('a guarda dos armazéns limpou (sair, excluir a conta): memória e relógio pendente vão junto', () => {
    vi.useFakeTimers()
    localStorage.setItem(CHAVE_DO_DONO, 'conta-a')
    registrarNoHistorico([fala('1', 'Conversa da A')])
    window.dispatchEvent(new Event(EVENTO_DE_ARMAZENS_LIMPOS))
    expect(lerHistorico()).toEqual([])
    vi.advanceTimersByTime(1000)
    expect(localStorage.getItem(CHAVE_DO_HISTORICO)).toBeNull()
  })

  it('OUTRA ABA trocou de conta ou apagou o histórico (evento storage): esta aba esquece', () => {
    vi.useFakeTimers()
    localStorage.setItem(CHAVE_DO_DONO, 'conta-a')
    registrarNoHistorico([fala('1', 'Conversa da A')])
    window.dispatchEvent(new StorageEvent('storage', { key: CHAVE_DO_DONO, newValue: 'conta-b' }))
    expect(lerHistorico()).toEqual([])
    registrarNoHistorico([fala('2', 'De novo')])
    window.dispatchEvent(new StorageEvent('storage', { key: CHAVE_DO_HISTORICO, newValue: null }))
    expect(lerHistorico()).toEqual([])
  })

  it('fail-closed: sem dono conhecido nada vai ao aparelho; guardado de outro dono, sem dono ou velho é apagado ao ler', () => {
    vi.useFakeTimers()
    registrarNoHistorico([fala('1', 'Sem dono')])
    vi.advanceTimersByTime(1000)
    expect(localStorage.getItem(CHAVE_DO_HISTORICO)).toBeNull()
    expect(lerHistorico()).toHaveLength(1)

    const guardar = (extra: Record<string, unknown>) =>
      localStorage.setItem(
        CHAVE_DO_HISTORICO,
        JSON.stringify({
          v: 2,
          em: Date.now(),
          dono: 'conta-a',
          falas: [{ id: 'x', original: 'Da A', traducao: '', em: 1 }],
          ...extra,
        }),
      )
    localStorage.setItem(CHAVE_DO_DONO, 'conta-b')
    for (const extra of [
      {},
      { dono: undefined },
      { dono: 'conta-b', em: Date.now() - VALIDADE_DO_HISTORICO_MS - 1 },
      { v: 1 },
    ]) {
      _reiniciarHistoricoParaTestes()
      guardar(extra)
      expect(lerHistorico(), JSON.stringify(extra)).toEqual([])
      expect(localStorage.getItem(CHAVE_DO_HISTORICO)).toBeNull()
    }
    _reiniciarHistoricoParaTestes()
    guardar({ dono: 'conta-b' })
    expect(lerHistorico().map((f) => f.original)).toEqual(['Da A'])
  })

  it('a chave do histórico e a das preferências moram num armazém POR CONTA (saem ao trocar de conta)', () => {
    const chaves = CONJUNTOS.flatMap((c) => c.chaves)
    expect(chaves).toContain(CHAVE_DO_HISTORICO)
    expect(chaves).toContain(CHAVE_DA_LEGENDA_ESTUDO)
  })
})

describe('LegendaEstudo premium (componente)', () => {
  const montar = (extra: Partial<React.ComponentProps<typeof LegendaEstudo>> = {}) =>
    render(<LegendaEstudo falas={FALAS} aoFechar={vi.fn()} encaixe="janela" {...extra} />)

  it('FAIXA: sem topo, sem legenda das marcas e sem coluna; a fala em letra grande e a pílula com os controles', () => {
    tamanhoDaCaixa(1200, 90)
    montar()
    const regiao = screen.getByRole('region', { name: 'Legendas flutuantes' })
    expect(regiao.getAttribute('data-modo')).toBe('faixa')
    expect(regiao.querySelector('.le-topo')).toBeNull()
    expect(regiao.querySelector('.le-legenda')).toBeNull()
    expect(screen.queryByRole('complementary', { name: 'Palavras desta sessão' })).toBeNull()
    expect(regiao.querySelector('.le-faixa-o')?.textContent).toBe('We should watch the next match together.')
    expect(regiao.querySelector('.le-faixa-t')?.textContent).toBe('A gente devia assistir ao próximo jogo junto.')
    const pilula = screen.getByRole('toolbar', { name: 'Controles da legenda' })
    expect(pilula.hasAttribute('data-visivel')).toBe(false)
    fireEvent.pointerMove(regiao)
    expect(pilula.hasAttribute('data-visivel')).toBe(true)
    for (const nome of ['Fala anterior (←)', 'Pausar (Espaço)', 'Histórico desta sessão (H)', 'Mais opções'])
      expect(within(pilula).getByRole('button', { name: nome })).toBeTruthy()
  })

  it('FAIXA baixa (60 px): só a tradução; ← volta fala a fala sem perder o ao vivo, e "Ao vivo" volta', () => {
    tamanhoDaCaixa(800, 60)
    montar()
    const regiao = screen.getByRole('region', { name: 'Legendas flutuantes' })
    expect(regiao.querySelector('.le-faixa-o')).toBeNull()
    expect(regiao.querySelector('.le-faixa-t')?.textContent).toBe('A gente devia assistir ao próximo jogo junto.')
    fireEvent.keyDown(document, { key: 'ArrowLeft' })
    expect(regiao.querySelector('.le-faixa-t')?.textContent).toBe('Sim, o último gol foi inacreditável.')
    expect(screen.getByText('1 fala atrás')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'ArrowLeft' })
    expect(regiao.querySelector('.le-faixa-t')?.textContent).toBe('Você viu a rodada final ontem à noite?')
    fireEvent.click(screen.getByRole('button', { name: 'Ao vivo' }))
    expect(regiao.querySelector('.le-faixa-t')?.textContent).toBe('A gente devia assistir ao próximo jogo junto.')
  })

  it('FAIXA: a fala fica o tempo de leitura antes de a próxima entrar; o mouse por cima segura a troca', () => {
    vi.useFakeTimers()
    tamanhoDaCaixa(1200, 90)
    const { rerender } = montar({ falas: [FALAS[0]] })
    const texto = () => document.querySelector('.le-faixa-o')?.textContent
    rerender(<LegendaEstudo falas={[FALAS[0], FALAS[1]]} aoFechar={vi.fn()} encaixe="janela" />)
    expect(texto()).toBe(FALAS[0].original)
    const regiao = screen.getByRole('region', { name: 'Legendas flutuantes' })
    fireEvent.pointerEnter(regiao)
    act(() => {
      vi.advanceTimersByTime(12_000)
    })
    expect(texto()).toBe(FALAS[0].original)
    fireEvent.pointerLeave(regiao)
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(texto()).toBe(FALAS[1].original)
  })

  it('HISTÓRICO: H abre a sessão inteira por cima, com busca e copiar; Esc fecha e a legenda segue', async () => {
    const escrever = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: escrever } })
    registrarNoHistorico([fala('0', 'Earlier this morning', 'Mais cedo hoje de manhã'), ...FALAS])
    montar()
    fireEvent.keyDown(document, { key: 'h' })
    const dialogo = screen.getByRole('dialog', { name: 'Histórico desta sessão' })
    expect(within(dialogo).getAllByRole('listitem')).toHaveLength(4)
    fireEvent.change(within(dialogo).getByRole('searchbox', { name: 'Buscar no que foi dito' }), {
      target: { value: 'manha' },
    })
    expect(within(dialogo).getAllByRole('listitem')).toHaveLength(1)
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Copiar esta fala' }))
    expect(escrever).toHaveBeenCalledWith('Earlier this morning\nMais cedo hoje de manhã')
    await act(async () => undefined)
    /* Esc dentro da busca primeiro limpa; depois fecha. */
    fireEvent.keyDown(within(dialogo).getByRole('searchbox'), { key: 'Escape' })
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Histórico desta sessão' })).toBeNull()
    expect(document.querySelectorAll('.le-item')).toHaveLength(3)
  })

  it('TEMA e MOSTRAR no "Mais": claro/escuro fixam a janela, "Só a tradução" esconde o original; tudo lembrado', () => {
    montar()
    fireEvent.click(screen.getByRole('button', { name: 'Mais opções' }))
    const menu = screen.getByRole('group', { name: 'Mais opções' })
    fireEvent.click(within(menu).getByRole('button', { name: 'Escuro' }))
    const regiao = screen.getByRole('region', { name: 'Legendas flutuantes' })
    expect(regiao.getAttribute('data-tema')).toBe('escuro')
    fireEvent.click(within(menu).getByRole('button', { name: 'Tradução' }))
    expect(document.querySelectorAll('.le-o')).toHaveLength(0)
    expect(document.querySelectorAll('.le-t.so-traducao')).toHaveLength(3)
    expect(lerPreferenciasDaLegendaEstudo()).toMatchObject({ tema: 'escuro', mostrar: 'traducao' })
    fireEvent.click(within(menu).getByRole('button', { name: 'Do app' }))
    expect(regiao.hasAttribute('data-tema')).toBe(false)
    /* Na PiP o fundo é sempre opaco (a janela do sistema não fica transparente): o controle não aparece. */
    expect(within(menu).queryByRole('slider', { name: 'Opacidade do fundo' })).toBeNull()
  })

  it('dentro do app, o fundo tem opacidade ajustável; a ajuda (?) lista os atalhos', () => {
    render(<LegendaEstudo falas={FALAS} aoFechar={vi.fn()} encaixe="painel" />)
    const regiao = screen.getByRole('region', { name: 'Legendas flutuantes' })
    fireEvent.click(screen.getByRole('button', { name: 'Mais opções' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Opacidade do fundo' }), { target: { value: '0.7' } })
    expect(regiao.style.getPropertyValue('--le-fundo-alfa')).toBe('0.7')
    fireEvent.keyDown(regiao, { key: '?' })
    expect(screen.getByRole('dialog', { name: 'Atalhos do teclado' }).textContent).toContain('Histórico desta sessão')
  })

  it('estado honesto: "Captura parada" quando a captura não roda; "Sem som há 30 s" depois de meio minuto mudo', () => {
    vi.useFakeTimers()
    const { rerender } = montar({ escuta: { rotulo: 'Ouvindo', gravando: false } })
    expect(screen.getByText('Captura parada')).toBeTruthy()
    const nivelRef = { current: 0 }
    rerender(
      <LegendaEstudo
        falas={FALAS}
        aoFechar={vi.fn()}
        encaixe="janela"
        escuta={{ rotulo: 'Ouvindo', gravando: true, nivelRef }}
      />,
    )
    expect(screen.getByText('Ao vivo')).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(31_000)
    })
    expect(screen.getByText('Sem som há 30 s')).toBeTruthy()
  })
})
