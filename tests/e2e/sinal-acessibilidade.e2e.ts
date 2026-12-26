/**
 * O SINAL SEM VIOLAÇÃO GRAVE DE ACESSIBILIDADE (WCAG 2.2 AA pelo axe, ver `_acessibilidade.ts`): cada tela do desenho novo
 * (flag `visual_sinal`), no computador e no celular, no escuro e no claro, sem rolagem de lado e sem erro de página.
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
  '/loja',
  '/plano',
  '/perfil',
  '/ajustes',
  '/ajuda',
]

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name === 'tablet-768', 'a varredura roda no computador e no celular')
  await page.route(/huggingface\.co|\.hf\.co|cdn-lfs/, (r) => r.abort())
  await page.route(/\/modelos\/bergamot\/|bergamot-translator-worker/, (r) => r.abort())
})
test.beforeAll(async () => {
  await semearCartoes()
  await semearSessaoComCartoes()
})

for (const modo of ['dark', 'light'] as const) {
  for (const caminho of TELAS) {
    test(`${modo === 'dark' ? 'escuro' : 'claro'} ${caminho}`, async ({ page }) => {
      const erros: string[] = []
      page.on('pageerror', (e) => erros.push(e.message))
      await page.addInitScript((m) => {
        localStorage.setItem('app_theme', 'sinal')
        localStorage.setItem('theme', m)
      }, modo)
      await comFlags(page, { visual_sinal: true })
      await page.goto(caminho)
      await expect(page.getByTestId('cabecalho-do-sinal')).toBeVisible({ timeout: 60_000 })
      await assentar(page)
      await fecharSobreposicoes(page)
      expect(await violacoesGraves(page)).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      expect(erros).toEqual([])
    })
  }
}

/* 26/12/2026: duas folhas pintavam o mesmo aviso, e a conquista nova saía com a letra da cor do fundo. */
for (const modo of ['dark', 'light'] as const) {
  test(`${modo === 'dark' ? 'escuro' : 'claro'}: o aviso de novidade se lê`, async ({ page }) => {
    await page.addInitScript((m) => {
      localStorage.setItem('app_theme', 'sinal')
      localStorage.setItem('theme', m)
    }, modo)
    await comFlags(page, { visual_sinal: true })
    await page.goto('/')
    await expect(page.getByTestId('cabecalho-do-sinal')).toBeVisible({ timeout: 60_000 })
    await assentar(page)
    await fecharSobreposicoes(page)
    await page.evaluate(() => {
      const d = document.createElement('div')
      d.className = 'novidade-discreta'
      d.id = 'aviso-de-teste'
      d.innerHTML =
        '<span class="novidade-texto"><b>Conquista nova</b><small>+20 Seeds</small></span><button type="button" class="btn btn-outline peq">Ver</button>'
      document.body.append(d)
    })
    const aviso = page.locator('#aviso-de-teste')
    const cores = await aviso.evaluate((e) =>
      [e, e.querySelector('b')!, e.querySelector('button')!]
        .map((x) => getComputedStyle(x))
        .map((s, i) => (i ? s.color : s.backgroundColor)),
    )
    expect(cores[1]).not.toBe(cores[0])
    expect(cores[2]).not.toBe(cores[0])
    await expect(aviso).toBeInViewport({ ratio: 1 })
    expect(await violacoesGraves(page)).toEqual([])
  })
}
