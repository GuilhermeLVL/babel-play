// @vitest-environment jsdom
/**
 * O CSS CHEGA À DOCUMENT PiP SEM DEPENDER DA REDE DA JANELA (`prepararJanela`, `lib/legendas/janelaDoNavegador`).
 *
 * O dono abriu a legenda v2 na PiP do staging (Chrome real) e a janela veio SEM ESTILO: fundo branco, "Times", botões crus.
 * No build de produção o CSS do app são `<link rel="stylesheet">` (no dev, `<style>` do Vite); a cópia levava o `<link>` e a
 * janela, um `about:blank`, tinha de BAIXAR cada folha. Quando esse pedido não completa (na bancada: a interceptação de rede do
 * Playwright prende os pedidos da janela e reproduz a captura do dono, "Times" e fundo transparente), nada se aplica. Agora o
 * texto das folhas que a página JÁ carregou vai em `<style>`, na mesma ordem; a folha que chega depois (o chunk sob demanda da
 * v2) vai quando carregar; as fontes já carregadas vão como `FontFace`.
 */
import { afterEach, describe, expect, it } from 'vitest'

import { absolutizarUrls, comReserva, estiloDoConteiner, prepararJanela } from '../src/lib/legendas/janelaDoNavegador'

/** Uma janela "PiP" de mentira: um documento à parte, como o `about:blank` da Document PiP. */
function janelaFalsa(): Window {
  const doc = document.implementation.createHTMLDocument('pip')
  return { document: doc } as unknown as Window
}

/** Um `<link rel=stylesheet>` cujo CSS a página já carregou (o `sheet` de verdade não existe no jsdom). */
function linkCarregado(href: string, regras: string[]): HTMLLinkElement {
  const l = document.createElement('link')
  l.rel = 'stylesheet'
  l.href = href
  Object.defineProperty(l, 'sheet', {
    configurable: true,
    get: () => ({ href: l.href, cssRules: regras.map((cssText) => ({ cssText })) }),
  })
  return l
}

const textoDosEstilos = (doc: Document) => [...doc.head.querySelectorAll('style')].map((s) => s.textContent).join('\n')
const esperar = () => new Promise((r) => setTimeout(r, 0))

afterEach(() => {
  document.head.innerHTML = ''
  document.body.innerHTML = ''
  document.documentElement.removeAttribute('lang')
  document.documentElement.removeAttribute('dir')
})

describe('prepararJanela: o CSS vai como texto, sem a janela baixar nada', () => {
  it('a folha <link> que a página já carregou chega à janela como <style> (não como outro <link> a baixar)', () => {
    document.head.appendChild(linkCarregado('/assets/index-abc.css', ['.le-raiz { color: red; }']))
    const win = janelaFalsa()
    const parar = prepararJanela(win)
    expect(textoDosEstilos(win.document)).toContain('.le-raiz { color: red; }')
    expect(win.document.head.querySelector('link[rel="stylesheet"]')).toBeNull()
    parar()
  })

  it('a folha que chega DEPOIS (o chunk sob demanda da v2) entra quando carrega, sem a janela baixar', async () => {
    const win = janelaFalsa()
    const parar = prepararJanela(win)
    const l = document.createElement('link')
    l.rel = 'stylesheet'
    l.href = '/assets/LegendaEstudo-xyz.css'
    document.head.appendChild(l)
    await esperar()
    /* Ainda carregando: fica um <link> provisório (o navegador tenta a rede) ... */
    expect(win.document.head.querySelector('link[rel="stylesheet"]')).not.toBeNull()
    /* ... e, quando a página termina de carregar, vira texto. */
    Object.defineProperty(l, 'sheet', {
      configurable: true,
      get: () => ({ href: l.href, cssRules: [{ cssText: '.le-topo { display: flex; }' }] }),
    })
    l.dispatchEvent(new Event('load'))
    expect(textoDosEstilos(win.document)).toContain('.le-topo { display: flex; }')
    expect(win.document.head.querySelector('link[rel="stylesheet"]')).toBeNull()
    parar()
  })

  it('um <style> injetado depois (Vite no dev, HMR) também chega, e a troca do texto acompanha', async () => {
    const win = janelaFalsa()
    const parar = prepararJanela(win)
    const s = document.createElement('style')
    s.textContent = '.a { color: blue; }'
    document.head.appendChild(s)
    await esperar()
    expect(textoDosEstilos(win.document)).toContain('color: blue')
    s.textContent = '.a { color: green; }'
    await esperar()
    expect(textoDosEstilos(win.document)).toContain('color: green')
    expect(textoDosEstilos(win.document)).not.toContain('color: blue')
    parar()
  })

  it('a ORDEM da cascata é a da página, e a folha que some da página some da janela', async () => {
    const a = document.createElement('style')
    a.textContent = '.x { order: 1; }'
    const c = document.createElement('style')
    c.textContent = '.x { order: 3; }'
    document.head.append(a, c)
    const win = janelaFalsa()
    const parar = prepararJanela(win)
    const b = document.createElement('style')
    b.textContent = '.x { order: 2; }'
    c.before(b)
    await esperar()
    expect(textoDosEstilos(win.document).replace(/\s+/g, ' ')).toMatch(/order: 1.*order: 2.*order: 3/)
    c.remove()
    await esperar()
    expect(textoDosEstilos(win.document)).not.toContain('order: 3')
    parar()
  })

  it('url() relativo de uma folha vira absoluto pela URL DA FOLHA (no <style> ele resolveria pela página)', () => {
    expect(absolutizarUrls('src: url(./fonte.woff2) format("woff2")', 'https://x.dev/assets/a.css')).toBe(
      'src: url("https://x.dev/assets/fonte.woff2") format("woff2")',
    )
    expect(absolutizarUrls('background: url("data:image/png;base64,AA")', 'https://x.dev/a.css')).toBe(
      'background: url("data:image/png;base64,AA")',
    )
    expect(absolutizarUrls('src: url(/assets/f.woff2)', 'https://x.dev/assets/a.css')).toBe(
      'src: url("https://x.dev/assets/f.woff2")',
    )
  })

  it('a folha MOVIDA (a camada do polimento reordena) muda de lugar sem voltar à rede', async () => {
    const a = linkCarregado('/assets/a.css', ['.a { order: 1; }'])
    const b = linkCarregado('/assets/b.css', ['.b { order: 2; }'])
    document.head.append(a, b)
    const win = janelaFalsa()
    const parar = prepararJanela(win)
    /* No meio da mudança o navegador ainda não tem o `sheet` do nó movido. */
    Object.defineProperty(b, 'sheet', { configurable: true, get: () => null })
    a.before(b)
    await esperar()
    expect(win.document.head.querySelector('link')).toBeNull()
    expect(textoDosEstilos(win.document).replace(/\s+/g, ' ')).toMatch(/order: 2.*order: 1/)
    parar()
  })
})

/**
 * A FOLHA PRINCIPAL NO <BODY> (auditoria de 16/12/2026, `docs/auditorias/legenda-pip-2026-12-16.md`): em produção o esqueleto do
 * Início (`scripts/vite/esqueletoDoInicio.ts`) põe o `index-*.css` depois do `#root`. A cópia só do `<head>` deixava a janela
 * sem tokens, sem Tailwind e sem a Inter: "Times", fundo branco e 30 px de altura.
 */
describe('prepararJanela: as folhas do documento inteiro', () => {
  it('a folha do <body> (a do esqueleto) chega à janela, DEPOIS das do <head> (a ordem da cascata)', () => {
    document.head.appendChild(linkCarregado('/assets/LiveCapture-a.css', ['.cabeca { order: 1; }']))
    const root = document.createElement('div')
    root.id = 'root'
    document.body.append(root, linkCarregado('/assets/index-abc.css', ['.corpo { order: 2; }']))
    const win = janelaFalsa()
    const parar = prepararJanela(win)
    expect(textoDosEstilos(win.document).replace(/\s+/g, ' ')).toMatch(/order: 1.*order: 2/)
    parar()
  })

  it('a folha que entra no <body> depois de a janela abrir também chega; a que sai, sai', async () => {
    const win = janelaFalsa()
    const parar = prepararJanela(win)
    const s = document.createElement('style')
    s.textContent = '.tardia { color: red; }'
    document.body.appendChild(s)
    await esperar()
    expect(textoDosEstilos(win.document)).toContain('.tardia')
    s.remove()
    await esperar()
    expect(textoDosEstilos(win.document)).not.toContain('.tardia')
    parar()
  })

  it('um <style> dentro de um componente (não filho direto do <body>) não é folha da página', () => {
    const comp = document.createElement('div')
    const s = document.createElement('style')
    s.textContent = '.do-componente { color: red; }'
    comp.appendChild(s)
    document.body.appendChild(comp)
    const win = janelaFalsa()
    const parar = prepararJanela(win)
    expect(textoDosEstilos(win.document)).not.toContain('.do-componente')
    parar()
  })

  it('a janela recebe o idioma, a direção e um título', () => {
    document.documentElement.setAttribute('lang', 'ar')
    document.documentElement.setAttribute('dir', 'rtl')
    const win = janelaFalsa()
    const parar = prepararJanela(win, document, 'Legendas flutuantes · Frasy')
    expect(win.document.documentElement.getAttribute('lang')).toBe('ar')
    expect(win.document.documentElement.getAttribute('dir')).toBe('rtl')
    expect(win.document.title).toBe('Legendas flutuantes · Frasy')
    parar()
  })
})

describe('o estilo crítico do contêiner, com reserva', () => {
  it('um token vira var() com o valor da página como reserva', () => {
    document.documentElement.style.setProperty('--canvas', '#17130f')
    expect(comReserva('var(--canvas)')).toBe('var(--canvas, #17130f)')
    document.documentElement.style.removeProperty('--canvas')
  })

  it('sem o token nem na página, a reserva fixa; cor concreta fica como está', () => {
    expect(comReserva('var(--canvas)', document, '#e6e2d6')).toBe('var(--canvas, #e6e2d6)')
    expect(comReserva('#141210')).toBe('#141210')
  })

  it('o contêiner ocupa a janela e nunca fica sem fonte nem fundo (não depende do Tailwind)', () => {
    const e = estiloDoConteiner('var(--canvas)')
    expect(e).toMatchObject({
      position: 'fixed',
      top: '0',
      left: '0',
      width: '100%',
      height: '100%',
      overflow: 'hidden',
    })
    expect(e.background).toMatch(/^var\(--canvas, #/)
    expect(e.fontFamily).toMatch(/^var\(--font-body, .*sans-serif\)$/)
  })
})
