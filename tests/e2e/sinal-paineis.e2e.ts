/**
 * OS PAINÉIS QUE ABREM POR CIMA (flag `visual_sinal`): cada botão que abre alguma coisa, em cada tela, abre algo que cabe na
 * janela e cujo texto não sai cortado. Nasceu do painel "Processamento" do Ao vivo (25/12/2026): ele herdava o estilo do
 * selo, saía pela direita da tela e empilhava ícone e texto, e nenhum teste abria painel nenhum.
 */
import { expect, test } from '@playwright/test'

import { violacoesGraves } from './_acessibilidade'
import { semearCartoes, semearSessaoComCartoes } from './_fixtures'
import { assentar, fecharSobreposicoes } from './_helpers'
import { comFlags } from './_interprete'

const TELAS = [
  '/',
  '/capturar',
  '/interprete',
  '/cartoes',
  '/cartoes/palavras',
  '/jogar',
  '/biblioteca',
  '/livros',
  '/estatisticas',
  '/estilo',
  '/perfil',
  '/ajustes',
  '/ajuda',
]
const GATILHOS = ':is(button, [role="button"], [role="combobox"]):is([aria-haspopup], [aria-expanded="false"]):visible'

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name === 'tablet-768', 'a varredura roda no computador e no celular')
  await page.route(/huggingface\.co|\.hf\.co|cdn-lfs/, (r) => r.abort())
  await page.route(/\/modelos\/bergamot\/|bergamot-translator-worker/, (r) => r.abort())
})
test.beforeAll(async () => {
  await semearCartoes()
  await semearSessaoComCartoes()
})

for (const caminho of TELAS) {
  test(`painéis de ${caminho}`, async ({ page }, info) => {
    test.setTimeout(180_000)
    await page.addInitScript(() => {
      localStorage.setItem('app_theme', 'sinal')
      localStorage.setItem('theme', 'light')
    })
    await comFlags(page, { visual_sinal: true })
    const abrir = async () => {
      await page.goto(caminho)
      await expect(page.getByTestId('cabecalho-do-sinal')).toBeVisible({ timeout: 60_000 })
      await assentar(page)
      await fecharSobreposicoes(page)
    }
    await abrir()
    const quantos = await page.locator(GATILHOS).count()
    const problemas: string[] = []
    for (let i = 0; i < quantos; i++) {
      if (i) await abrir()
      const gatilho = page.locator(GATILHOS).nth(i)
      if (!(await gatilho.count())) continue
      const nome = ((await gatilho.getAttribute('aria-label')) || (await gatilho.innerText())).trim().slice(0, 40)
      await gatilho.scrollIntoViewIfNeeded()
      await gatilho.click()
      await page.waitForTimeout(700)
      /* sem placa de vídeo, o palco segura os quadros e a folha ainda pode estar subindo: mede com ela parada */
      await page.evaluate(() =>
        Promise.race([
          Promise.allSettled(
            document
              .getAnimations()
              .filter((a) => a.effect?.getTiming().iterations !== Infinity)
              .map((a) => a.finished),
          ),
          new Promise((ok) => setTimeout(ok, 8000)),
        ]).then(() => undefined),
      )
      const achados = await page.evaluate(() => {
        const caixas = [
          ...document.querySelectorAll<HTMLElement>(
            '.st-fo, dialog[open], [role="dialog"], [role="menu"], [role="listbox"]',
          ),
        ].filter((c) => c.getBoundingClientRect().width > 0)
        const ruins: string[] = []
        const nav = document.querySelector('.s-nav')?.getBoundingClientRect()
        for (const c of caixas) {
          const r = c.getBoundingClientRect()
          const eu = c.className.toString().split(' ')[0] || c.tagName
          if (c.matches('.st-fo') && nav && nav.top > innerHeight / 2 && r.bottom > nav.top + 1)
            ruins.push(`${eu} passa por baixo da navegação`)
          if (c.matches('.q-vivo-folha') && r.width < innerWidth - 1) ruins.push(`${eu} não ocupa a largura do celular`)
          if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)
            ruins.push(`${eu} sai da janela (${[r.left, r.top, r.right, r.bottom].map(Math.round)})`)
          if (c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).overflowX !== 'visible')
            ruins.push(`${eu} rola de lado`)
          const nos = document.createTreeWalker(c, NodeFilter.SHOW_TEXT)
          while (nos.nextNode()) {
            const no = nos.currentNode as Text
            const pai = no.parentElement
            if (!no.data.trim() || !pai || pai.closest('.sr-only, svg, style, script, option')) continue
            const faixa = document.createRange()
            faixa.selectNodeContents(no)
            const t = faixa.getBoundingClientRect()
            if (!t.width || !t.height || getComputedStyle(pai).visibility === 'hidden') continue
            const rolagem = pai.closest('[class*="chs"], [class*="seg"], [role="tablist"], [role="radiogroup"]')
            if (
              (t.left < r.left - 1 || t.right > r.right + 1) &&
              (!rolagem || rolagem.scrollWidth <= rolagem.clientWidth)
            )
              ruins.push(`${eu}: texto cortado "${no.data.trim().slice(0, 40)}"`)
          }
        }
        return ruins
      })
      problemas.push(...achados.map((a) => `[${nome}] ${a}`))
      problemas.push(...(await violacoesGraves(page)).map((v) => `[${nome}] ${JSON.stringify(v)}`))
      if (process.env.FOTOS_DOS_PAINEIS)
        await page.screenshot({
          path: `${process.env.FOTOS_DOS_PAINEIS}/${info.project.name}${caminho.replace(/\//g, '_')}-${i}.png`,
        })
    }
    expect(problemas).toEqual([])
  })
}
