// @vitest-environment jsdom
/**
 * AS TELAS QUE FALTAVAM DO DESENHO NOVO — a aba Jogos da sessão (`telas3.js:74-82`), o narrador da
 * Leitura (`telas3.js:28-62, 71-73`) e o item "Planos" da busca (`telas2.js:143-152`).
 *
 * A igualdade de medidas com o protótipo é provada pelo comparador
 * (`scripts/polimento/roteiros/{sessao-jogos,sessao-leitura,busca,sobre,ajuda}*.json`). Aqui fica o
 * que ele não mede: o que cada ladrilho faz com o dado de verdade, a marcação palavra por palavra (o
 * navegador de teste não narra) e em que edição o "Planos" aparece.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const palco = vi.hoisted(() => ({ questNovo: true, estatica: false }))
vi.mock('../src/lib/dispositivo/telaNovaDoQuest', async (original) => {
  const real = await original<typeof import('../src/lib/dispositivo/telaNovaDoQuest')>()
  return { ...real, useQuestNovo: () => palco.questNovo }
})
vi.mock('../src/lib/edicaoEstatica', async (original) => {
  const real = await original<typeof import('../src/lib/edicaoEstatica')>()
  return { ...real, edicaoEstatica: () => palco.estatica }
})
vi.mock('../src/data/api', async (original) => {
  const real = await original<typeof import('../src/data/api')>()
  return { ...real, fetchDeck: vi.fn(async () => []) }
})

import BuscaGlobal from '../src/components/BuscaGlobal'
import { criarMarcador, ENTRE_LINHAS_MS, PASSO_DA_PALAVRA_MS } from '../src/lib/polimento/sessao'

afterEach(cleanup)
beforeEach(() => {
  palco.questNovo = true
  palco.estatica = false
})

/* ── O narrador da Leitura: o mesmo marcador da Transcrição, sobre as `.ql-frase` ──────────────── */
describe('O narrador da Leitura marca palavra por palavra', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('acende as `.w` da frase narrada a cada 210 ms e segue sozinho depois de 520 ms', () => {
    document.body.innerHTML = `<div id="r">
      <button class="ql-frase"><span class="ql-o"><span class="w">We</span> <span class="w">ship</span></span></button>
      <button class="ql-frase"><span class="ql-o"><span class="w">Fair</span></span></button>
    </div>`
    const raiz = document.getElementById('r')!
    const marcador = criarMarcador(() => raiz, '.ql-frase')
    const ditas = () => [...raiz.querySelectorAll('.w.dita')].map((w) => w.textContent)
    const seguinte = vi.fn()

    marcador.linha(0, seguinte)
    expect(ditas()).toEqual(['We'])
    vi.advanceTimersByTime(PASSO_DA_PALAVRA_MS)
    expect(ditas()).toEqual(['We', 'ship'])
    vi.advanceTimersByTime(PASSO_DA_PALAVRA_MS + ENTRE_LINHAS_MS - 1)
    expect(seguinte).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(seguinte).toHaveBeenCalledTimes(1)

    marcador.parar()
    expect(ditas()).toEqual([])
    document.body.innerHTML = ''
  })
})

/* ── A busca: "Planos" depois do último item ───────────────────────────────────────────────────── */
describe('A busca do desenho novo tem o item "Planos"', () => {
  const abrir = async () => {
    const aoNavegar = vi.fn()
    const tela = render(
      <BuscaGlobal
        aberta
        aoFechar={() => {}}
        recordings={[]}
        aoNavegar={aoNavegar}
        vencidasAgora={0}
        escuro={false}
        aoAlternarTema={() => {}}
        perfil="pro"
      />,
    )
    await act(async () => {})
    const itens = () => [...document.querySelectorAll<HTMLButtonElement>('.paleta-cmd .cmd-item')]
    return { ...tela, aoNavegar, itens }
  }

  it('é o último das sugestões, com o ícone do protótipo, e leva aos Planos', async () => {
    const { itens, aoNavegar } = await abrir()
    const rotulos = itens().map((b) => b.querySelector('.cmd-t')?.textContent)
    // `prototipo.js:605-615` + `telas2.js:143-152`: captura, as cinco primeiras telas e "Planos".
    expect(rotulos).toHaveLength(7)
    expect(rotulos[0]).toBe('Iniciar captura')
    expect(rotulos.at(-1)).toBe('Planos')
    const planos = itens().at(-1)!
    expect(planos.querySelector('.cmd-ico svg')?.classList.contains('lucide-sparkles')).toBe(true)
    fireEvent.click(planos)
    expect(aoNavegar).toHaveBeenCalledWith('planos')
  })

  it('digitando, "Planos" continua achável e com o mesmo ícone', async () => {
    const { itens } = await abrir()
    fireEvent.change(document.querySelector('#cmd-q')!, { target: { value: 'plan' } })
    const achados = itens().filter((b) => b.querySelector('.cmd-t')?.textContent === 'Planos')
    expect(achados).toHaveLength(1)
    expect(achados[0].querySelector('.cmd-ico svg')?.classList.contains('lucide-sparkles')).toBe(true)
  })

  it('não entra nas sugestões da edição sem servidor', async () => {
    palco.estatica = true
    const estatica = await abrir()
    expect(estatica.itens().map((b) => b.querySelector('.cmd-t')?.textContent)).not.toContain('Planos')
  })
})
