/**
 * AS ANIMAÇÕES DO SINAL ANDAM (flag `visual_sinal`): no normal e no Modo desempenho a cena se mexe; com as animações desligadas
 * ela fica parada; e trocar o interruptor vale na hora, sem recarregar. Em 25/12/2026 o Modo desempenho congelava a onda, e
 * desligá-lo não a trazia de volta até recarregar a página.
 */
import { expect, type Page, test } from '@playwright/test'

import { assentar, fecharSobreposicoes } from './_helpers'
import { comFlags } from './_interprete'

/** Quantas imagens diferentes o palco mostrou em 3 s (o servidor de testes desenha por software: poucas já provam). */
const quadros = (page: Page) =>
  page.evaluate(async () => {
    const x = document.createElement('canvas')
    x.width = 160
    x.height = 90
    const y = x.getContext('2d', { willReadFrequently: true })!
    const vistos = new Set<number>()
    const fim = performance.now() + 3000
    while (performance.now() < fim) {
      await new Promise((r) => requestAnimationFrame(r))
      const palco = document.querySelector<HTMLCanvasElement>('.sinal-palco canvas')
      if (!palco) continue
      y.clearRect(0, 0, 160, 90)
      y.drawImage(palco, 0, 0, 160, 90)
      const d = y.getImageData(0, 0, 160, 90).data
      let h = 0
      for (let i = 3; i < d.length; i += 4) h = (h * 31 + d[i]!) | 0
      if (h) vistos.add(h)
    }
    return vistos.size
  })

const abrir = async (page: Page, guardado: Record<string, string>) => {
  await page.route(/huggingface\.co|\.hf\.co|cdn-lfs/, (r) => r.abort())
  await page.addInitScript((g) => {
    if (sessionStorage.getItem('pronto')) return
    sessionStorage.setItem('pronto', '1')
    localStorage.setItem('app_theme', 'sinal')
    for (const [k, v] of Object.entries(g)) localStorage.setItem(k, v)
  }, guardado)
  await comFlags(page, { visual_sinal: true })
  await page.goto('/')
  await expect(page.getByTestId('cabecalho-do-sinal')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('html[data-palco="de-pe"]')).toBeAttached({ timeout: 30_000 })
  await assentar(page)
  await fecharSobreposicoes(page)
  await page.waitForTimeout(2500)
}

test.beforeEach(async ({ page: _ }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'uma tela basta: a regra é a mesma')
  test.setTimeout(120_000)
})

test('no Modo desempenho a cena se mexe, e desligar vale na hora', async ({ page }) => {
  await abrir(page, { 'babel.performance_mode': 'true' })
  expect(await quadros(page)).toBeGreaterThan(3)
  const antes = await page.locator('.sinal-palco canvas').evaluate((c) => (c as HTMLCanvasElement).width)
  await page.getByTestId('avatar-da-conta').click()
  await page.getByTestId('interruptor-desempenho').click()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(3000)
  expect(await page.evaluate(() => document.body.classList.contains('performance-mode'))).toBe(false)
  expect(await quadros(page)).toBeGreaterThan(3)
  expect(antes).toBeGreaterThan(0)
})

test('com as animações desligadas a cena fica parada', async ({ page }) => {
  await abrir(page, { 'babel.animations_enabled': 'false' })
  expect(await quadros(page)).toBeLessThanOrEqual(1)
})
