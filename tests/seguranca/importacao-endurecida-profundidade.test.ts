/**
 * IMPORTAÇÃO ENDURECIDA — profundidade estimada no HTML cru, ANTES do `parseHTML` (SEC-F2-2).
 * Uma cadeia de ~30 mil `<div>` cabe no teto de tags, mas o parse do linkedom custa segundos; a varredura linear recusa
 * antes. Teste direto da função: não sobe o app.
 */
import { describe, expect, it } from 'vitest'

import { MAX_PROFUNDIDADE_ESTIMADA_NO_HTML as MAX, profundidadeEstimadaAcimaDe } from '../../server/import/web'

const acima = (html: string) => profundidadeEstimadaAcimaDe(html, MAX)

describe('profundidadeEstimadaAcimaDe', () => {
  it('cadeia de 29.990 <div> é recusada em poucos ms', () => {
    const html = `<html><body>${'<div>'.repeat(29_990)}texto</body></html>`
    const t0 = performance.now()
    expect(acima(html)).toBe(true)
    expect(performance.now() - t0).toBeLessThan(200)
  })

  it('o teto é exato: MAX níveis passam, MAX + 1 não', () => {
    expect(acima('<div>'.repeat(MAX))).toBe(false)
    expect(acima('<div>'.repeat(MAX + 1))).toBe(true)
  })

  it('muitos <p>, <li>, <td>, <br>, <img> e autofechados sem fechamento não contam', () => {
    const n = 20_000
    expect(acima('<ul>' + '<li>item'.repeat(n) + '</ul>')).toBe(false)
    expect(acima('<p>a<br>b'.repeat(n))).toBe(false)
    expect(acima('<table>' + '<tr><td>x<td>y'.repeat(n) + '</table>')).toBe(false)
    expect(acima('<img src=x><hr/><br/>'.repeat(n))).toBe(false)
  })

  it('<div> em string de script/style/textarea e em comentário não conta', () => {
    const divs = '<div>'.repeat(MAX + 50)
    expect(acima(`<script>var s = "${divs}"</script>`)).toBe(false)
    expect(acima(`<style>/* ${divs} */</style>`)).toBe(false)
    expect(acima(`<textarea>${divs}</textarea>`)).toBe(false)
    expect(acima(`<!-- ${divs} -->`)).toBe(false)
    expect(acima(`<script>${divs}</script>${'<div>'.repeat(MAX + 1)}`)).toBe(true)
  })

  it('o fechamento desce (sem aberto, ignora) e páginas equilibradas não acumulam', () => {
    expect(acima('</div>'.repeat(MAX * 2) + '<div>'.repeat(MAX))).toBe(false)
    expect(acima('<div><span></div>'.repeat(50_000))).toBe(false)
    expect(acima('<div></span><b>x</b></div>'.repeat(50_000))).toBe(false)
    expect(acima('<div><span>a</span></div>'.repeat(50_000))).toBe(false)
  })

  it('`/>` só pula elemento void: <div/> abre (o linkedom aninha), e a cadeia de 29.990 é recusada rápido', () => {
    const t0 = performance.now()
    expect(acima('<html><body>' + '<div/>'.repeat(29_990) + '</body></html>')).toBe(true)
    expect(performance.now() - t0).toBeLessThan(200)
    expect(acima('<br/>'.repeat(MAX * 3) + '<hr/><img src=x />')).toBe(false)
  })

  it('XHTML legítimo com alguns <div/>, <br/> e <span/> passa', () => {
    const xhtml = '<html><body>' + '<div/><br/><span/><p>texto<br/>mais</p>'.repeat(200) + '</body></html>'
    expect(acima(xhtml)).toBe(false)
  })

  it('texto cru sem fechamento (<svg><title> sem </title>) não esconde a cadeia: recusada rápido', () => {
    // Medido: no linkedom o <title> aberto engole o resto como texto (não monta a cadeia), mas a varredura não pode
    // apostar nisso; errar para mais aqui é inofensivo.
    const t0 = performance.now()
    expect(acima('<svg><title>' + '<div>'.repeat(29_990))).toBe(true)
    expect(acima('<script>' + '<div>'.repeat(29_990))).toBe(true)
    expect(performance.now() - t0).toBeLessThan(200)
  })

  it('`<!--` sem `-->` engole o resto (o parser trata como comentário, medido): não conta', () => {
    expect(acima('<!-- ' + '<div>'.repeat(29_990))).toBe(false)
  })

  it('fechamento solto (`</b>` sem `<b>`) é ignorado como no parser: <div></b> x 29.990 é recusado rápido', () => {
    // Medido no linkedom: '<div></b>' x 50 monta profundidade 50.
    const t0 = performance.now()
    expect(acima('<html><body>' + '<div></b>'.repeat(29_990))).toBe(true)
    expect(performance.now() - t0).toBeLessThan(200)
  })

  for (const tag of ['title', 'script', 'style', 'textarea']) {
    it(`<${tag}> sem fechamento repetido 29.000 vezes + texto até ~4 MB é linear (< 200 ms)`, () => {
      const html = `<${tag}>`.repeat(29_000) + 'x'.repeat(4 * 1024 * 1024)
      const t0 = performance.now()
      acima(html)
      expect(performance.now() - t0).toBeLessThan(200)
    })
  }

  it('texto cru com fechamento: o cache não faz perder o miolo seguinte nem o fechamento mais à frente', () => {
    const divs = '<div>'.repeat(MAX + 50)
    expect(acima(`<script>${divs}</script><script>${divs}</script>`)).toBe(false)
    expect(acima(`<script>${divs}</script>${divs}<script>x</script>`)).toBe(true)
  })
})
