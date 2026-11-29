// @vitest-environment jsdom
/**
 * O CAÇA-PALAVRAS DO PROTÓTIPO (`src/components/minigames/CacaPalavrasDoPrototipo.tsx`), porte de
 * `jogos.js:534-637`: a grade 8×8, a lista de significados, o traço certo, o errado e o Radar.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MinigameItem, RoundReport } from '../src/core'

vi.mock('../src/lib/juice', () => ({
  contarAte: vi.fn(async () => {}),
  comemorar: vi.fn(),
  pontosDoElemento: vi.fn(),
  pontosFlutuantes: vi.fn(),
  tremor: vi.fn(),
  tremorDeTela: vi.fn(),
  pulsoDeZoom: vi.fn(),
  flashDeTela: vi.fn(),
  vibrar: vi.fn(),
  executarEfeito: vi.fn(),
  glitchDeTela: vi.fn(),
  multiplicador: () => 1,
}))
vi.mock('../src/lib/effects', () => ({ emitBurst: vi.fn() }))
vi.mock('../src/lib/soundFx', () => ({ play: vi.fn(), somMudo: () => true }))

const { default: CacaPalavrasDoPrototipo } = await import('../src/components/minigames/CacaPalavrasDoPrototipo')

const itens: MinigameItem[] = [
  { cardId: 'c1', prompt: 'tempestade', answer: 'storm', lang: 'en' },
  { cardId: 'c2', prompt: 'ponte', answer: 'bridge', lang: 'en' },
  { cardId: 'c3', prompt: 'nuvem', answer: 'cloud', lang: 'en' },
]
const esperar = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
const $ = (s: string) => document.querySelector<HTMLElement>(s)
const $$ = (s: string) => [...document.querySelectorAll<HTMLElement>(s)]
/* O placar é o da casca: o teste lê o rótulo e o relógio sem depender de qual desenho ela veste. */
const rotulo = () => $('.hud .entre .mut')?.textContent
const cel = (i: number) => $(`.grade-caca [data-c="${i}"]`) as HTMLElement
const DIRECOES = [
  [0, 1],
  [1, 0],
  [1, 1],
]
/** As células de uma palavra, achadas na grade (Médio: para a direita, para baixo ou na diagonal). */
function acharNaGrade(w: string): number[] {
  const g = $$('.grade-caca [data-c]').map((c) => c.textContent)
  for (let p = 0; p < 64; p++)
    for (const [dr, dc] of DIRECOES) {
      const r = Math.floor(p / 8)
      const c = p % 8
      if (r + dr * (w.length - 1) > 7 || c + dc * (w.length - 1) > 7) continue
      const cs = [...w].map((_, k) => (r + dr * k) * 8 + c + dc * k)
      if (cs.every((x, k) => g[x] === w[k])) return cs
    }
  throw new Error('não achei ' + w)
}
/** Arrasta de `a` a `b`: o jsdom não tem `elementFromPoint`, o teste diz qual célula está sob o ponteiro. */
function arrastar(a: number, b: number) {
  fireEvent.pointerDown(cel(a))
  document.elementFromPoint = () => cel(b)
  fireEvent.pointerMove(cel(b))
  fireEvent.pointerUp(cel(b))
}

let relatorio: RoundReport | null
beforeEach(() => {
  relatorio = null
  localStorage.clear()
  localStorage.setItem('babel.desenhoNovo', 'sim')
  vi.useFakeTimers({ shouldAdvanceTime: false })
  render(<CacaPalavrasDoPrototipo items={itens} onFinish={(r) => (relatorio = r)} onExit={() => undefined} />)
})
afterEach(() => {
  cleanup()
  document.querySelectorAll('.ganho, .fx-vinheta').forEach((x) => x.remove())
  vi.useRealTimers()
})

describe('o tabuleiro do Caça-palavras', () => {
  it('tem a grade 8×8 e a lista de significados, sem a palavra', () => {
    expect(($('.pj-miolo > .caca > .grade-caca') as HTMLElement).style.getPropertyValue('--n')).toBe('8')
    expect($$('.grade-caca [data-c]')).toHaveLength(64)
    expect($('.caca .label-mono')?.textContent).toBe('Ache a palavra que significa:')
    expect($$('.pistas li').map((li) => li.textContent)).toEqual(['tempestade', 'ponte', 'nuvem'])
    expect($('.pistas li svg')).not.toBeNull()
    expect($('.pj-ini')).toBeNull()
    expect($('[data-ajuda="radar"] .n')?.textContent).toBe('3')
    expect($('[data-ajuda="resposta"] .n')?.textContent).toBe('1')
    expect(rotulo()).toBe('0 de 3 palavras')
  })
})

describe('traçar', () => {
  it('o traço certo acende a palavra, risca a pista e mostra a palavra ao lado', () => {
    const cs = acharNaGrade('STORM')
    arrastar(cs[0], cs[4])
    expect(cs.every((c) => cel(c).className === 'achada')).toBe(true)
    expect(cel(cs[2]).style.getPropertyValue('--k')).toBe('2')
    expect($('.pistas li.feita')?.textContent).toBe('tempestadeSTORM')
    expect(rotulo()).toBe('1 de 3 palavras')
  })

  it('de trás para a frente também vale', () => {
    const cs = acharNaGrade('CLOUD')
    arrastar(cs[4], cs[0])
    expect($('.pistas li.feita b')?.textContent).toBe('CLOUD')
  })

  it('tocar na primeira letra e depois na última também traça', () => {
    const cs = acharNaGrade('CLOUD')
    fireEvent.pointerDown(cel(cs[0]))
    fireEvent.pointerUp(cel(cs[0]))
    fireEvent.pointerDown(cel(cs[4]))
    fireEvent.pointerUp(cel(cs[4]))
    expect($('.pistas li.feita b')?.textContent).toBe('CLOUD')
  })

  /* O teclado: o tabuleiro de antes tinha setas e Enter, e o do protótipo nasceu só com ponteiro. */
  const tecla = (key: string) => fireEvent.keyDown(document.activeElement as Element, { key })
  /** Leva o foco até a célula `para` só com as setas. */
  const andarAte = (para: number) => {
    const onde = () => Number((document.activeElement as HTMLElement).dataset.c)
    while (Math.floor(onde() / 8) !== Math.floor(para / 8)) tecla(onde() < para ? 'ArrowDown' : 'ArrowUp')
    while (onde() !== para) tecla(onde() < para ? 'ArrowRight' : 'ArrowLeft')
  }

  it('só uma célula entra na ordem do Tab, e as setas levam o foco sem sair da grade', () => {
    expect($$('.grade-caca [tabindex="0"]').map((c) => c.dataset.c)).toEqual(['0'])
    expect($$('.grade-caca [tabindex="-1"]')).toHaveLength(63)
    cel(0).focus()
    tecla('ArrowUp')
    tecla('ArrowLeft')
    expect(document.activeElement).toBe(cel(0))
    tecla('ArrowRight')
    tecla('ArrowDown')
    expect(document.activeElement).toBe(cel(9))
    expect($$('.grade-caca [tabindex="0"]').map((c) => c.dataset.c)).toEqual(['9'])
    tecla('End')
    expect(document.activeElement).toBe(cel(15))
    tecla('ArrowRight')
    expect(document.activeElement).toBe(cel(15))
  })

  it('acha uma palavra só com o teclado: setas, Enter na primeira letra, setas, Enter na última', () => {
    const cs = acharNaGrade('STORM')
    cel(0).focus()
    andarAte(cs[0])
    tecla('Enter')
    expect(cel(cs[0]).className).toBe('sel')
    andarAte(cs[4])
    /* Com a ponta marcada, o traço acompanha o foco. */
    expect(cs.every((c) => cel(c).className === 'sel')).toBe(true)
    tecla(' ')
    expect(cs.every((c) => cel(c).className === 'achada')).toBe(true)
    expect($('.pistas li.feita')?.textContent).toBe('tempestadeSTORM')
    expect(rotulo()).toBe('1 de 3 palavras')
    expect(document.activeElement).toBe(cel(cs[4]))
  })

  it('Esc desfaz a primeira ponta, e a pausa não abre por isso', () => {
    const naJanela = vi.fn()
    window.addEventListener('keydown', naJanela)
    const cs = acharNaGrade('CLOUD')
    cel(0).focus()
    andarAte(cs[0])
    tecla('Enter')
    naJanela.mockClear()
    tecla('Escape')
    expect(naJanela).not.toHaveBeenCalled()
    expect($$('.grade-caca .sel')).toHaveLength(0)
    /* Sem ponta, o Enter na última letra só marca a primeira ponta de um traço novo. */
    andarAte(cs[4])
    tecla('Enter')
    expect($('.pistas li.feita')).toBeNull()
    expect(cel(cs[4]).className).toBe('sel')
    /* E sem ponta a desfazer o Esc segue para a casca. */
    tecla('Escape')
    naJanela.mockClear()
    tecla('Escape')
    expect(naJanela).toHaveBeenCalledTimes(1)
    window.removeEventListener('keydown', naJanela)
  })

  it('o traço errado diz "Tente de novo" e não marca nada', () => {
    const cs = acharNaGrade('STORM')
    arrastar(cs[0], cs[1])
    expect($('.ganho.erro')?.textContent).toBe('Tente de novo')
    expect($$('.grade-caca .achada, .grade-caca .sel')).toHaveLength(0)
    expect(rotulo()).toBe('0 de 3 palavras')
  })

  it('o Radar acende as duas pontas de uma palavra por 4 s', () => {
    fireEvent.click($('[data-ajuda="radar"]') as HTMLElement)
    expect($$('.grade-caca .dica')).toHaveLength(2)
    expect($('.ganho')?.textContent).toBe('achei as pontas')
    expect($('[data-ajuda="radar"] .n')?.textContent).toBe('2')
    esperar(4000)
    expect($$('.grade-caca .dica')).toHaveLength(0)
  })

  it('"Ver resposta" mostra uma palavra por 3,6 s e o que se achar depois conta como com dica', () => {
    /* A casca do Jogar é quem dá o palco onde a resposta aparece: aqui o teste põe um. */
    cleanup()
    render(
      <section className="palco-jogo">
        <CacaPalavrasDoPrototipo items={itens} onFinish={(r) => (relatorio = r)} onExit={() => undefined} />
      </section>,
    )
    const ver = $('[data-ajuda="resposta"]') as HTMLButtonElement
    expect($('[data-ajuda="tempo"]')).toBeNull() /* sem relógio por jogada, sem "+10 s" */
    fireEvent.click(ver)
    expect($('.palco-jogo > .pj-resp')?.textContent).toBe('Resposta: STORM')
    expect(ver.disabled).toBe(true)
    esperar(3600)
    expect($('.pj-resp')).toBeNull()
    for (const w of ['STORM', 'BRIDGE', 'CLOUD']) {
      const cs = acharNaGrade(w)
      arrastar(cs[0], cs[cs.length - 1])
    }
    esperar(900)
    const feitos = (relatorio as RoundReport | null)?.items
    expect(feitos?.filter((o) => o.hinted).length).toBeGreaterThanOrEqual(1)
  })

  it('achar todas entrega o relatório 900 ms depois', () => {
    for (const w of ['STORM', 'BRIDGE', 'CLOUD']) {
      const cs = acharNaGrade(w)
      arrastar(cs[0], cs[cs.length - 1])
    }
    expect(relatorio).toBeNull()
    esperar(900)
    expect((relatorio as RoundReport | null)?.items.map((o) => o.correct)).toEqual([true, true, true])
    /* O que agenda a revisão: o jogo certo e o cartão DE CADA ITEM, sem repetir nenhum. */
    expect((relatorio as RoundReport | null)?.gameId).toBe('wordsearch')
    expect((relatorio as RoundReport | null)?.items.map((o) => o.cardId).sort()).toEqual(['c1', 'c2', 'c3'])
  })
})
