// @vitest-environment jsdom
/**
 * A LEGENDA FLUTUANTE V2, "MODO ESTUDO" (openspec `legenda-flutuante-v2`, flag `legenda_flutuante_v2`): a regra pura
 * (`core/legendas/legendaEstudo`) e o componente (`LegendaEstudo`). Provas: o topo nunca passa de quatro controles; a fala
 * em curso cresce SEM recriar as palavras (nada pisca: só a cauda troca de classe e a palavra corrigida troca só o texto);
 * "N novas" ao rolar para cima; o teclado (Espaço, + −, End, Esc); a janela pequena mostra só a atual e a anterior; tocar
 * a palavra a põe em "Palavras desta sessão" e salva pelo caminho de hoje; no perfil protegido o `•••` da legenda segura
 * nunca vira palavra; a letra fica num armazém por conta.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import LegendaEstudo, { LegendaEstudoNoApp } from '../src/components/views/captura/legendas/LegendaEstudo'
import type { LegendaAoVivo } from '../src/components/views/captura/legendas/LinhaDaLegenda'
import {
  ABERTURA_DO_ESTUDO,
  controlesDoTopo,
  estaNoFim,
  falasNaLista,
  juntarPalavraDaSessao,
  letraDoEstudo,
  marcaDaPalavra,
  marcasNaLegenda,
  MAX_CONTROLES_A_VISTA,
  normalizarEscala,
  proximaEscala,
  tamanhoDoEstudo,
} from '../src/core/legendas/legendaEstudo'
import { MARCADOR } from '../src/core/moderacao/legendaSegura'
import { CONJUNTOS } from '../src/lib/armazensDoAparelhoDaConta'
import type { Etiquetador } from '../src/lib/etiquetas/indiceDeEtiquetas'
import { CHAVE_DA_LEGENDA_ESTUDO } from '../src/lib/legendas/preferenciasDaLegendaEstudo'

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

const MARCAS: Record<string, string> = { unbelievable: 'nova-para-voce', round: 'aprendendo', match: 'dominada' }
const FORCAS: Record<string, 1 | 2 | 3 | 4> = { unbelievable: 1, round: 2, match: 4 }
function etiquetadorCom(comForca: boolean): Etiquetador {
  const n = (p: string) => p.toLowerCase()
  const e: Etiquetador = {
    etiqueta: (p) => MARCAS[n(p)] as never,
    salva: (p) => n(p) in FORCAS,
    forca: (p) => (comForca ? FORCAS[n(p)] : undefined),
    semNova: () => e,
  }
  return e
}

/** O tamanho medido da caixa (o jsdom não tem layout). */
function tamanhoDaCaixa(largura: number, altura: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ width: largura, height: altura, top: 0, left: 0, right: largura, bottom: altura, x: 0, y: 0 }) as DOMRect,
  )
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('núcleo da legenda v2', () => {
  it('P, M e G pelo tamanho real; sem medida, o M', () => {
    expect(tamanhoDoEstudo({ largura: 320, altura: 180 })).toBe('P')
    expect(tamanhoDoEstudo({ largura: 480, altura: 270 })).toBe('M')
    expect(tamanhoDoEstudo({ largura: 640, altura: 360 })).toBe('G')
    expect(tamanhoDoEstudo({ largura: 900, altura: 200 })).toBe('P')
    expect(tamanhoDoEstudo(null)).toBe('M')
    expect(tamanhoDoEstudo(ABERTURA_DO_ESTUDO)).toBe('M')
  })

  it('a pequena mostra só a fala atual e a anterior', () => {
    expect(falasNaLista('P')).toBe(2)
    expect(falasNaLista('M')).toBeGreaterThan(20)
  })

  it('nunca mais de quatro controles à vista, em qualquer tamanho e no celular', () => {
    for (const tam of ['P', 'M', 'G'] as const)
      for (const cel of [false, true]) {
        const c = controlesDoTopo(tam, cel)
        expect(c.length).toBeLessThanOrEqual(MAX_CONTROLES_A_VISTA)
        expect(c).toContain('pausar')
        expect(c).toContain('fechar')
      }
    expect(controlesDoTopo('G')).not.toContain('palavras')
    expect(controlesDoTopo('P')).toContain('palavras')
  })

  it('letra legível: nunca abaixo de 14 px, e a escala anda de 10 em 10 entre 80% e 150%', () => {
    expect(letraDoEstudo('P', 1).original).toBe(16)
    expect(letraDoEstudo('P', 0.1).original).toBeGreaterThanOrEqual(14)
    expect(letraDoEstudo('G', 1.5).original).toBeGreaterThan(letraDoEstudo('G', 1).original)
    expect(proximaEscala(1, 1)).toBe(1.1)
    expect(proximaEscala(1.5, 1)).toBe(1.5)
    expect(proximaEscala(0.8, -1)).toBe(0.8)
    expect(normalizarEscala('x')).toBe(1)
  })

  it('a marca sai da força (flag forca_na_legenda) ou, sem ela, da etiqueta de hoje', () => {
    expect(marcaDaPalavra(undefined, 1)).toBe('nova')
    expect(marcaDaPalavra(undefined, 3)).toBe('aprendendo')
    expect(marcaDaPalavra('nova-para-voce', 4)).toBe('sabe')
    expect(marcaDaPalavra('salva', undefined)).toBe('nova')
    expect(marcaDaPalavra('aprendendo', undefined)).toBe('aprendendo')
    expect(marcaDaPalavra('dominada', undefined)).toBe('sabe')
    expect(marcaDaPalavra('ignorada', undefined)).toBeUndefined()
    expect(marcasNaLegenda('P')).toEqual([])
    expect(marcasNaLegenda('G')).toEqual(['nova', 'aprendendo', 'sabe'])
  })

  it('palavras da sessão: a mais recente em cima, sem repetir, com limite', () => {
    const p = (chave: string) => ({ chave, palavra: chave, frase: 'x', marca: 'nova' as const })
    let l = juntarPalavraDaSessao([], p('a'))
    l = juntarPalavraDaSessao(l, p('b'))
    l = juntarPalavraDaSessao(l, p('a'))
    expect(l.map((x) => x.chave)).toEqual(['a', 'b'])
    expect(juntarPalavraDaSessao(l, p('c'), 2).map((x) => x.chave)).toEqual(['c', 'a'])
    expect(estaNoFim({ scrollHeight: 500, scrollTop: 290, clientHeight: 200 })).toBe(true)
    expect(estaNoFim({ scrollHeight: 500, scrollTop: 100, clientHeight: 200 })).toBe(false)
  })
})

describe('LegendaEstudo (componente)', () => {
  const montar = (extra: Partial<React.ComponentProps<typeof LegendaEstudo>> = {}) =>
    render(<LegendaEstudo falas={FALAS} aoFechar={vi.fn()} encaixe="janela" {...extra} />)

  it('a lista com original e tradução, topo fino (ao vivo) e no máximo quatro botões', () => {
    montar()
    const regiao = screen.getByRole('region', { name: 'Legendas flutuantes' })
    expect(regiao.querySelectorAll('.le-item')).toHaveLength(3)
    expect(screen.getByText('A gente devia assistir ao próximo jogo junto.')).toBeTruthy()
    const topo = screen.getByRole('toolbar', { name: 'Controles da legenda' })
    expect(within(topo).getByText('Ao vivo')).toBeTruthy()
    expect(within(topo).getAllByRole('button').length).toBeLessThanOrEqual(4)
    expect(within(topo).getByRole('button', { name: 'Fechar as legendas flutuantes' })).toBeTruthy()
  })

  it('as palavras ganham a marca da força (com forca_na_legenda, também data-forca)', () => {
    const { rerender } = montar({ etiquetador: etiquetadorCom(false) })
    expect(document.querySelector('[data-palavra="unbelievable"]')?.getAttribute('data-marca')).toBe('nova')
    expect(document.querySelector('[data-palavra="round"]')?.getAttribute('data-marca')).toBe('aprendendo')
    expect(document.querySelector('[data-palavra="match"]')?.getAttribute('data-marca')).toBe('sabe')
    expect(document.querySelector('[data-palavra="round"]')?.hasAttribute('data-forca')).toBe(false)
    rerender(<LegendaEstudo falas={FALAS} aoFechar={vi.fn()} encaixe="janela" etiquetador={etiquetadorCom(true)} />)
    expect(document.querySelector('[data-palavra="round"]')?.getAttribute('data-forca')).toBe('2')
  })

  it('a fala em curso cresce SEM recriar as palavras: só a cauda troca de classe, a corrigida troca só o texto', () => {
    const parcial = (original: string, confirmado: string) =>
      fala('9', original, '', { parcial: true, confirmado: confirmado || undefined })
    const { rerender } = render(
      <LegendaEstudo falas={[parcial('Yeah the last gold', 'Yeah the')]} aoFechar={vi.fn()} encaixe="janela" />,
    )
    const item = () => document.querySelector('[data-fala="9"]')!
    const spans = () => [...item().querySelectorAll<HTMLElement>('[data-palavra]')]
    const antes = spans()
    expect(antes.map((s) => s.textContent)).toEqual(['Yeah', 'the', 'last', 'gold'])
    expect(antes.map((s) => s.classList.contains('le-prov'))).toEqual([false, false, true, true])
    expect(item().classList.contains('atual')).toBe(true)

    /* "gold" vira "goal" e a fala cresce: os mesmos nós, mais um no fim. */
    rerender(
      <LegendaEstudo
        falas={[parcial('Yeah the last goal was', 'Yeah the last goal')]}
        aoFechar={vi.fn()}
        encaixe="janela"
      />,
    )
    const depois = spans()
    expect(depois).toHaveLength(5)
    for (let i = 0; i < antes.length; i++) expect(depois[i]).toBe(antes[i])
    expect(depois[3].textContent).toBe('goal')
    expect(depois.map((s) => s.classList.contains('le-prov'))).toEqual([false, false, false, false, true])

    /* Fecha: nenhuma palavra recriada, nenhuma cauda. */
    rerender(
      <LegendaEstudo
        falas={[fala('9', 'Yeah the last goal was great.', 'Sim, o último gol foi ótimo.')]}
        aoFechar={vi.fn()}
        encaixe="janela"
      />,
    )
    const final = spans()
    for (let i = 0; i < depois.length; i++) expect(final[i]).toBe(depois[i])
    expect(item().querySelectorAll('.le-prov')).toHaveLength(0)
    expect(item().classList.contains('atual')).toBe(false)
  })

  it('"N novas" aparece quando a pessoa rola para cima e some ao voltar ao fim', () => {
    const { rerender } = montar()
    const lista = screen.getByRole('log', { name: 'Falas' })
    Object.defineProperty(lista, 'scrollHeight', { configurable: true, value: 1000 })
    Object.defineProperty(lista, 'clientHeight', { configurable: true, value: 200 })
    act(() => {
      fireEvent.wheel(lista, { deltaY: -100 })
      lista.scrollTop = 100
      fireEvent.scroll(lista)
    })
    expect(screen.queryByRole('button', { name: /nova/ })).toBeNull()
    rerender(
      <LegendaEstudo
        falas={[...FALAS, fala('4', 'Bring snacks.', 'Traga petiscos.')]}
        aoFechar={vi.fn()}
        encaixe="janela"
      />,
    )
    rerender(
      <LegendaEstudo
        falas={[...FALAS, fala('4', 'Bring snacks.', 'Traga petiscos.'), fala('5', 'Deal.', 'Fechado.')]}
        aoFechar={vi.fn()}
        encaixe="janela"
      />,
    )
    const novas = screen.getByRole('button', { name: /2 novas/ })
    fireEvent.click(novas)
    expect(screen.queryByRole('button', { name: /novas?/ })).toBeNull()
  })

  it('uma rolagem que vem do layout (sem gesto da pessoa) não tira a lista do fim', () => {
    const { rerender } = montar()
    const lista = screen.getByRole('log', { name: 'Falas' })
    Object.defineProperty(lista, 'scrollHeight', { configurable: true, value: 1000 })
    Object.defineProperty(lista, 'clientHeight', { configurable: true, value: 200 })
    act(() => {
      lista.scrollTop = 100
      fireEvent.scroll(lista)
    })
    expect(lista.scrollTop).toBe(1000)
    rerender(<LegendaEstudo falas={[...FALAS, fala('4', 'Bring snacks.')]} aoFechar={vi.fn()} encaixe="janela" />)
    expect(screen.queryByRole('button', { name: /nova/ })).toBeNull()
  })

  it('teclado: Espaço pausa e continua, + e − mudam a letra, End volta ao fim, Esc fecha a gaveta', () => {
    montar()
    const regiao = screen.getByRole('region', { name: 'Legendas flutuantes' })
    fireEvent.keyDown(document, { key: ' ' })
    expect(screen.getByText('Pausada')).toBeTruthy()
    expect(regiao.classList.contains('pausado')).toBe(true)
    fireEvent.keyDown(document, { key: 'End' })
    expect(screen.getByText('Ao vivo')).toBeTruthy()

    const letra = () => regiao.style.getPropertyValue('--le-o')
    expect(letra()).toBe('16px')
    fireEvent.keyDown(document, { key: '+' })
    expect(letra()).toBe('17.5px')
    fireEvent.keyDown(document, { key: '-' })
    fireEvent.keyDown(document, { key: '-' })
    expect(letra()).toBe('14.5px')
    expect(JSON.parse(localStorage.getItem(CHAVE_DA_LEGENDA_ESTUDO)!)).toMatchObject({ escala: 0.9, escalaDaFaixa: 1 })

    fireEvent.click(screen.getByRole('button', { name: 'Palavras desta sessão' }))
    expect(screen.getByRole('complementary', { name: 'Palavras desta sessão' })).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('complementary', { name: 'Palavras desta sessão' })).toBeNull()
  })

  it('pausada, a lista congela (a captura segue) e conta as que chegaram; continuar volta ao fim', () => {
    const { rerender } = montar()
    fireEvent.click(screen.getByRole('button', { name: 'Pausar (Espaço)' }))
    rerender(<LegendaEstudo falas={[...FALAS, fala('4', 'Bring snacks.')]} aoFechar={vi.fn()} encaixe="janela" />)
    expect(document.querySelector('[data-fala="4"]')).toBeNull()
    expect(screen.getByRole('button', { name: /1 nova/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Continuar (Espaço)' }))
    expect(document.querySelector('[data-fala="4"]')).toBeTruthy()
  })

  it('a janela pequena (320×180) mostra só a fala atual e a anterior; a grande põe as palavras em coluna', () => {
    tamanhoDaCaixa(320, 180)
    const { unmount } = montar()
    expect(document.querySelectorAll('.le-item')).toHaveLength(2)
    expect(document.querySelector('.le-raiz')?.getAttribute('data-tam')).toBe('P')
    unmount()
    vi.restoreAllMocks()
    tamanhoDaCaixa(640, 360)
    montar()
    expect(document.querySelector('.le-raiz')?.getAttribute('data-tam')).toBe('G')
    expect(screen.getByRole('complementary', { name: 'Palavras desta sessão' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Palavras desta sessão' })).toBeNull()
  })

  it('tocar a palavra a marca, abre a gaveta com a glosa e salva pelo fichamento de hoje', async () => {
    const aoConsultarPalavra = vi.fn(async () => ({ traducao: 'petiscos' }))
    const aoSalvarPalavra = vi.fn(async () => '"snacks" entrou no seu vocabulário')
    render(
      <LegendaEstudo
        falas={[fala('4', 'Bring snacks, please.', 'Traga petiscos, por favor.')]}
        aoFechar={vi.fn()}
        encaixe="janela"
        aoConsultarPalavra={aoConsultarPalavra}
        aoSalvarPalavra={aoSalvarPalavra}
      />,
    )
    fireEvent.click(document.querySelector('[data-palavra="snacks"]')!)
    expect(document.querySelector('[data-palavra="snacks"]')?.classList.contains('le-foco')).toBe(true)
    const gaveta = screen.getByRole('complementary', { name: 'Palavras desta sessão' })
    expect(aoConsultarPalavra).toHaveBeenCalledWith('snacks', 'Bring snacks, please.', 'en')
    expect(await within(gaveta).findByText('petiscos')).toBeTruthy()
    await act(async () => {
      fireEvent.click(within(gaveta).getByRole('button', { name: 'Salvar snacks no vocabulário' }))
    })
    expect(aoSalvarPalavra).toHaveBeenCalledWith({
      palavra: 'snacks',
      frase: 'Bring snacks, please.',
      lang: 'en',
      traducao: 'petiscos',
    })
    expect(
      within(gaveta)
        .getByRole('button', { name: /snacks: "snacks" entrou/ })
        .getAttribute('aria-pressed'),
    ).toBe('true')
  })

  it('perfil protegido: o ••• da legenda segura nunca vira palavra (não se toca, não se salva)', () => {
    render(
      <LegendaEstudo
        falas={[fala('7', `reveal the ${MARCADOR} quest`, `revele a ${MARCADOR} missão`)]}
        aoFechar={vi.fn()}
        encaixe="janela"
        etiquetador={etiquetadorCom(false)}
      />,
    )
    expect(screen.getAllByTestId('palavra-ocultada')).toHaveLength(2)
    const palavras = [...document.querySelectorAll('[data-palavra]')].map((e) => e.getAttribute('data-palavra'))
    expect(palavras).toEqual(['reveal', 'the', 'quest'])
    expect(document.body.textContent).not.toMatch(/data-palavra="•/)
  })

  it('só a fala FECHADA é anunciada ao leitor de tela, nunca o parcial', () => {
    const { rerender } = render(
      <LegendaEstudo falas={[fala('1', 'Hello there', '', { parcial: true })]} aoFechar={vi.fn()} encaixe="janela" />,
    )
    const anuncio = () => document.querySelector('.le-anuncio')?.textContent
    expect(anuncio()).toBe('')
    rerender(<LegendaEstudo falas={[fala('1', 'Hello there.', 'Olá.')]} aoFechar={vi.fn()} encaixe="janela" />)
    expect(anuncio()).toBe('Hello there. — Olá.')
    expect(screen.getByRole('log', { name: 'Falas' }).getAttribute('aria-live')).toBe('off')
  })

  it('dentro do app: o mesmo desenho; no celular as palavras ficam em fichas e o Espaço da página é da página', () => {
    render(<LegendaEstudoNoApp falas={FALAS} aoFechar={vi.fn()} celular />)
    const caixa = screen.getByTestId('legenda-estudo-no-app')
    expect(caixa.classList.contains('no-celular')).toBe(true)
    expect(caixa.querySelector('.le-raiz')?.getAttribute('data-encaixe')).toBe('celular')
    expect(screen.getByRole('complementary', { name: 'Palavras desta sessão' })).toBeTruthy()
    fireEvent.keyDown(document, { key: ' ' })
    expect(screen.getByText('Ao vivo')).toBeTruthy()
  })

  it('"N novas" conta pelas falas que chegaram, mesmo com a captura guardando só as últimas (janela deslizante)', () => {
    const janela = (ate: number) =>
      Array.from({ length: 24 }, (_, i) =>
        fala(String(ate - 23 + i), `Line ${ate - 23 + i}.`, `Linha ${ate - 23 + i}.`),
      )
    const { rerender } = render(<LegendaEstudo falas={janela(30)} aoFechar={vi.fn()} encaixe="janela" />)
    fireEvent.click(screen.getByRole('button', { name: 'Pausar (Espaço)' }))
    rerender(<LegendaEstudo falas={janela(33)} aoFechar={vi.fn()} encaixe="janela" />)
    expect(screen.getByRole('button', { name: /3 novas/ })).toBeTruthy()
  })

  it('a glosa que não responde desiste em 8 s, mesmo com falas novas chegando no meio', async () => {
    vi.useFakeTimers()
    try {
      const nunca = vi.fn(() => new Promise<{ traducao: string }>(() => {}))
      const { rerender } = render(
        <LegendaEstudo
          falas={[fala('1', 'Bring snacks.')]}
          aoFechar={vi.fn()}
          encaixe="janela"
          aoConsultarPalavra={nunca}
        />,
      )
      fireEvent.click(document.querySelector('[data-palavra="snacks"]')!)
      expect(screen.getByText('Consultando…')).toBeTruthy()
      act(() => vi.advanceTimersByTime(3000))
      rerender(
        <LegendaEstudo
          falas={[fala('1', 'Bring snacks.'), fala('2', 'Deal.')]}
          aoFechar={vi.fn()}
          encaixe="janela"
          aoConsultarPalavra={nunca}
          etiquetador={etiquetadorCom(false)}
        />,
      )
      act(() => vi.advanceTimersByTime(6000))
      expect(screen.queryByText('Consultando…')).toBeNull()
      expect(screen.getByText('Sem tradução')).toBeTruthy()
      expect(nunca).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a escala da letra mora num armazém POR CONTA (sai ao trocar de conta)', () => {
    expect(CONJUNTOS.flatMap((c) => c.chaves)).toContain(CHAVE_DA_LEGENDA_ESTUDO)
  })
})
