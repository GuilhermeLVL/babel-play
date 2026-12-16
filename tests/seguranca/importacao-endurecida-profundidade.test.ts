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
    expect(acima('<img src=x><hr/><div/>'.repeat(n))).toBe(false)
  })

  it('<div> em string de script/style/textarea e em comentário não conta', () => {
    const divs = '<div>'.repeat(MAX + 50)
    expect(acima(`<script>var s = "${divs}"</script>`)).toBe(false)
    expect(acima(`<style>/* ${divs} */</style>`)).toBe(false)
    expect(acima(`<textarea>${divs}</textarea>`)).toBe(false)
    expect(acima(`<!-- ${divs} -->`)).toBe(false)
    expect(acima(`<script>${divs}</script>${'<div>'.repeat(MAX + 1)}`)).toBe(true)
  })

  it('o fechamento desce (piso em 0) e páginas equilibradas não acumulam', () => {
    expect(acima('</div>'.repeat(MAX * 2) + '<div>'.repeat(MAX))).toBe(false)
    expect(acima('<div><span>a</span></div>'.repeat(50_000))).toBe(false)
  })
})
