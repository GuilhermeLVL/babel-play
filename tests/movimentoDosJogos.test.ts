// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  DISTRIBUI_MS,
  distribuir,
  juntarPar,
  PASSO_DO_PAR,
  PASSO_MS,
  passoAte,
  recolher,
  virarCarta,
} from '../src/lib/polimento/cartas'
import { ESFRIA_MS, guardarNome, receberNome } from '../src/lib/polimento/continuidade'
import { flutuar, retornoDeAcerto, tremer } from '../src/lib/polimento/jogos'
import { numeroNoTexto, quantoSubiu, subirNumeros } from '../src/lib/polimento/numeros'
import { assentar } from '../src/lib/polimento/resposta'
import { armarDeslize, chegarCarta, DESLIZE, notaDoDeslize, sairComNota } from '../src/lib/polimento/rodadaSinal'

/**
 * O MOVIMENTO DOS JOGOS E DA REVISÃO NO SINAL (`docs/movimento.md`). O que se prende aqui é o que um olho não vê num quadro só:
 * a face troca de perfil, o gesto decide para onde IA, o número termina no valor de verdade, e com menos movimento nada anda.
 */

interface Animada {
  el: Element
  quadros: Keyframe[]
  o: KeyframeAnimationOptions
}
let animadas: Animada[] = []
let terminar: (() => void)[] = []

const caixa = (el: Element, x: number, y: number, w = 100, h = 60) => {
  el.getBoundingClientRect = () =>
    ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y }) as DOMRect
  Object.defineProperty(el, 'offsetWidth', { value: w, configurable: true })
  return el
}
const novo = (html: string) => {
  document.body.insertAdjacentHTML('beforeend', html)
  return document.body.lastElementChild as HTMLElement
}

beforeEach(() => {
  animadas = []
  terminar = []
  Element.prototype.animate = function (this: Element, quadros: Keyframe[], o: KeyframeAnimationOptions) {
    animadas.push({ el: this, quadros, o })
    const finished = new Promise<void>((ok) => terminar.push(() => ok()))
    return { finished, cancel: () => undefined, id: '' } as unknown as Animation
  } as typeof Element.prototype.animate
  document.documentElement.dataset.px = 'on'
  document.documentElement.dataset.visual = 'sinal'
  document.body.className = 'animations-on'
})
afterEach(() => {
  document.body.innerHTML = ''
  document.body.className = ''
  delete document.documentElement.dataset.px
  delete document.documentElement.dataset.visual
  delete (Element.prototype as { animate?: unknown }).animate
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('as cartas da mesa', () => {
  it('a face só troca quando a carta está de perfil', async () => {
    const el = novo('<button class="carta"></button>')
    const trocar = vi.fn()
    const giro = virarCarta(el, trocar)
    expect(trocar).not.toHaveBeenCalled()
    expect(String(animadas[0].quadros[1].transform)).toContain('rotateY(90deg)')
    terminar[0]()
    await giro
    expect(trocar).toHaveBeenCalledTimes(1)
    /* a segunda metade recomeça do outro perfil: o texto nunca aparece espelhado */
    expect(String(animadas[1].quadros[0].transform)).toContain('rotateY(-90deg)')
  })

  it('um giro novo aposenta o anterior, que não troca mais nada', async () => {
    const el = novo('<button class="carta"></button>')
    const [a, b] = [vi.fn(), vi.fn()]
    const um = virarCarta(el, a)
    const dois = virarCarta(el, b)
    terminar.forEach((f) => f())
    await Promise.all([um, dois])
    expect(a).not.toHaveBeenCalled()
    expect(b).toHaveBeenCalledTimes(1)
  })

  it('o par dá um passo um na direção do outro, menor que o vão entre as cartas', () => {
    expect(passoAte([0, 0], [300, 0])).toEqual([PASSO_DO_PAR, 0])
    expect(passoAte([0, 300], [0, 0])).toEqual([0, -PASSO_DO_PAR])
    expect(passoAte([10, 10], [10, 10])).toEqual([0, 0])
    const [a, b] = [caixa(novo('<i></i>'), 0, 0), caixa(novo('<i></i>'), 400, 0)] as HTMLElement[]
    juntarPar(a, b)
    expect(String(animadas[0].quadros[1].transform)).toContain(`translate(${PASSO_DO_PAR}px, 0px)`)
    expect(String(animadas[1].quadros[1].transform)).toContain(`translate(${-PASSO_DO_PAR}px, 0px)`)
  })

  it('distribui do desenho do baralho, uma por vez, e recolhe dentro da pausa que o jogo já fazia', () => {
    const tela = novo('<div class="st-mesa"><div class="t"></div><div class="st-mesa-cena"></div></div>')
    caixa(tela.querySelector('.st-mesa-cena')!, 700, 100, 200, 200)
    const mesa = caixa(tela.querySelector('.t')!, 0, 0, 400, 400)
    const cartas = Array.from({ length: 16 }, (_, i) => {
      const c = document.createElement('button')
      mesa.append(c)
      return caixa(c, (i % 4) * 100, 0) as HTMLElement
    })
    distribuir(mesa, cartas)
    /* o meio da cena é (800, 200) e o da primeira carta, (50, 30) */
    expect(String(animadas[0].quadros[0].transform)).toContain('translate(750px, 170px)')
    expect(animadas.map((a) => a.o.delay)).toEqual(cartas.map((_, i) => i * PASSO_MS))
    expect(15 * PASSO_MS + DISTRIBUI_MS).toBeLessThanOrEqual(800)
    animadas = []
    recolher(mesa, cartas, 400)
    expect(Math.max(...animadas.map((a) => Number(a.o.delay) + Number(a.o.duration)))).toBeLessThanOrEqual(400)
  })
})

describe('acerto e erro no Sinal: o retorno mora na peça', () => {
  it('o acerto assenta e o erro balança três vezes, cada vez menos; nenhum clarão na borda da tela', () => {
    const el = caixa(novo('<button></button>'), 100, 200, 300, 60) as HTMLElement
    retornoDeAcerto(el)
    expect(animadas).toHaveLength(1)
    expect(document.querySelector('.fx-vinheta')).toBeNull()
    tremer(el)
    const x = animadas[1].quadros.map((q) => Math.abs(Number(/-?[\d.]+/.exec(String(q.transform))?.[0])))
    expect(x[1]).toBeLessThanOrEqual(8)
    for (let i = 2; i < x.length; i++) expect(x[i]).toBeLessThan(x[i - 1])
    expect(Number(animadas[1].o.duration)).toBeLessThanOrEqual(400)
    /* a classe do protótipo é reescrita pelo React no meio do balanço */
    expect(el.classList.contains('pj-treme')).toBe(false)
  })

  it('a peça grande cresce menos: o pulo é em px, não em porcentagem', () => {
    const cresce = (w: number) => {
      animadas = []
      assentar(caixa(novo('<b></b>'), 0, 0, w))
      return w * (Number(/scale\(([\d.]+)\)/.exec(String(animadas[0].quadros[1].transform))?.[1]) - 1)
    }
    expect(cresce(120)).toBeLessThanOrEqual(12)
    expect(cresce(900)).toBeLessThanOrEqual(12.5)
  })

  it('o "+N" nasce em cima da peça, e a frase longa não sai cortada na beirada', () => {
    const el = caixa(novo('<button></button>'), 0, 300, 40, 60)
    flutuar(el, '+12')
    const g = document.querySelector<HTMLElement>('.ganho')!
    expect(parseFloat(g.style.top)).toBeLessThanOrEqual(300)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(140)
    flutuar(el, 'quer uma ajuda?', '')
    expect(parseFloat([...document.querySelectorAll<HTMLElement>('.ganho')].at(-1)!.style.left)).toBe(78)
  })
})

describe('os números do fim sobem', () => {
  it('só conta o que vale contar', () => {
    expect(numeroNoTexto('194')).toEqual({ antes: '', valor: 194, depois: '' })
    expect(numeroNoTexto('88%')).toEqual({ antes: '', valor: 88, depois: '%' })
    expect(numeroNoTexto('7 de 8')).toEqual({ antes: '', valor: 7, depois: ' de 8' })
    /* poucos, hora, milhar escrito e texto ficam como estão */
    for (const t of ['×3', '3 de 8', '10:22', '1.250', 'dez']) expect(numeroNoTexto(t)).toBeNull()
  })

  it('vai de 0 ao valor sem passar do ponto nem voltar', () => {
    const v = Array.from({ length: 21 }, (_, i) => quantoSubiu(194, i / 20))
    expect(v[0]).toBe(0)
    expect(v.at(-1)).toBe(194)
    expect([...v].sort((a, b) => a - b)).toEqual(v)
    expect(quantoSubiu(10, -0.4)).toBe(0)
  })

  it('usa o nó de texto do React e, parado no meio, devolve o texto exato', () => {
    const el = novo('<dd>7 de 8</dd>')
    const no = el.firstChild
    const parar = subirNumeros([el])
    expect(el.textContent).toBe('0 de 8')
    parar()
    expect(el.firstChild).toBe(no)
    expect(el.textContent).toBe('7 de 8')
    expect(el.style.minWidth).toBe('')
  })
})

describe('o jogo escolhido vira a rodada', () => {
  const nome = (tag: string, x: number, y: number, corpo: string) => {
    const el = caixa(novo(`<${tag} style="font-size:${corpo}">Memória</${tag}>`), x, y)
    return el
  }
  it('o nome chega de onde estava, na proporção das duas letras', () => {
    guardarNome(nome('h2', 40, 470, '30px'))
    expect(receberNome(nome('h1', 140, 80, '15px'))).toBe(true)
    expect(animadas[0].quadros[0].transform).toBe('translate(-100px, 390px) scale(2)')
    /* foi recebido: não chega duas vezes */
    expect(receberNome(nome('h1', 140, 80, '15px'))).toBe(false)
  })
  it('outro nome, ou um que esfriou, não voa', () => {
    guardarNome(nome('h2', 40, 470, '30px'))
    const outro = nome('h1', 140, 80, '15px')
    outro.textContent = 'Corredor'
    expect(receberNome(outro)).toBe(false)
    const agora = performance.now()
    guardarNome(nome('h2', 40, 470, '30px'))
    vi.spyOn(performance, 'now').mockReturnValue(agora + ESFRIA_MS + 200)
    expect(receberNome(nome('h1', 140, 80, '15px'))).toBe(false)
  })
})

describe('o dedo na carta da revisão', () => {
  it('a nota é para onde o gesto ia', () => {
    expect(notaDoDeslize(DESLIZE + 1, 0, 0)).toBe('b')
    expect(notaDoDeslize(-DESLIZE - 1, 0, 0)).toBe('e')
    expect(notaDoDeslize(50, 0, 0)).toBeNull()
    /* peteleca: pouco caminho, muita velocidade */
    expect(notaDoDeslize(50, 0, 700)).toBe('b')
    /* voltou com o dedo antes de soltar: desistiu */
    expect(notaDoDeslize(120, 0, -900)).not.toBe('b')
    /* tremor rápido e rolagem não são nota */
    expect(notaDoDeslize(15, 0, 3000)).toBeNull()
    expect(notaDoDeslize(90, 80, 0)).toBeNull()
  })

  const montar = () => {
    const tela = novo(
      '<div class="st"><div class="st-toque"><h2 class="st-escrita">rio</h2></div><div class="st-pe-centro"><p class="st-frase">The river.</p><div class="st-notas"><button class="st-b" data-nota="e"></button><button class="st-b" data-nota="b"></button></div></div></div>',
    )
    return {
      toque: tela.querySelector<HTMLElement>('.st-toque')!,
      pe: tela.querySelector<HTMLElement>('.st-pe-centro')!,
    }
  }
  const dedo = (el: Element, tipo: string, x: number) => {
    const e = new MouseEvent(tipo, { clientX: x, clientY: 0, bubbles: true })
    Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: 'touch' } })
    el.dispatchEvent(e)
  }

  it('segue o dedo 1:1, acende a nota que daria e a entrega ao soltar', () => {
    const c = montar()
    const aoDarNota = vi.fn()
    const largar = armarDeslize(c, { pode: () => true, verso: () => true, aoMostrar: vi.fn(), aoDarNota })
    dedo(c.toque, 'pointerdown', 100)
    dedo(c.toque, 'pointermove', 140)
    expect(c.toque.style.transform).toBe('translateX(40px)')
    expect(c.pe.querySelector<HTMLElement>('.st-frase')!.style.transform).toBe('translateX(40px)')
    expect(c.pe.querySelector('[data-mira]')).toBeNull()
    dedo(c.toque, 'pointermove', 200)
    expect(c.pe.querySelector<HTMLElement>('[data-mira]')?.dataset.nota).toBe('b')
    dedo(c.toque, 'pointerup', 200)
    expect(aoDarNota).toHaveBeenCalledExactlyOnceWith('b')
    largar()
  })

  it('na frente, tocar mostra e arrastar não faz nada', () => {
    const c = montar()
    const aoMostrar = vi.fn()
    armarDeslize(c, { pode: () => true, verso: () => false, aoMostrar, aoDarNota: vi.fn() })
    dedo(c.toque, 'pointerdown', 100)
    dedo(c.toque, 'pointermove', 180)
    expect(c.toque.style.transform).toBe('')
    dedo(c.toque, 'pointerup', 180)
    expect(aoMostrar).not.toHaveBeenCalled()
    dedo(c.toque, 'pointerdown', 100)
    dedo(c.toque, 'pointerup', 102)
    expect(aoMostrar).toHaveBeenCalledTimes(1)
  })

  it('a carta que sai termina de sair por cima da nova, escondida do leitor de tela, e some', async () => {
    const c = montar()
    sairComNota(c, 1, null)
    c.pe.querySelector('.st-frase')!.textContent = 'The bridge.'
    chegarCarta(c, false)
    const folha = document.querySelector('.mj-saindo')!
    expect(folha.textContent).toContain('The river.')
    expect(folha.getAttribute('aria-hidden')).toBe('true')
    terminar.forEach((f) => f())
    await new Promise((ok) => setTimeout(ok, 0))
    expect(document.querySelector('.mj-saindo')).toBeNull()
  })
})

describe('menos movimento', () => {
  it.each(['performance-mode', ''])(
    'com "%s" (ou a camada desligada) nada anda e o estado final é o mesmo',
    async (classe) => {
      document.body.className = classe
      if (!classe) document.documentElement.dataset.px = 'off'
      const el = caixa(novo('<button class="carta">7 de 8</button>'), 0, 0) as HTMLElement
      const trocar = vi.fn()
      void virarCarta(el, trocar)
      expect(trocar).toHaveBeenCalledTimes(1) // na hora, sem esperar giro nenhum
      juntarPar(el, el)
      distribuir(el, [el])
      recolher(el, [el], 400)
      assentar(el)
      subirNumeros([el])
      guardarNome(el)
      expect(receberNome(el)).toBe(false)
      expect(animadas).toHaveLength(0)
      expect(el.textContent).toBe('7 de 8')
    },
  )
})
