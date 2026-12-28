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
  '/estilo',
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
