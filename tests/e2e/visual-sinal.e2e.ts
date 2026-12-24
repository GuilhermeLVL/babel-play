import { expect, test } from '@playwright/test'

import { comFlags } from './_interprete'

/** A ONDA DO SINAL (flag `visual_sinal`): aparece no Início e na captura com a flag, e sem ela as telas são as de antes. */
for (const [tela, endereco, pronta] of [
  ['Início', '/', 'inicio-do-quest'],
  ['captura', '/capturar', 'captura-do-prototipo'],
] as const) {
  test(`${tela}: a onda só existe com a flag`, async ({ page }) => {
    await comFlags(page, {})
    await page.goto(endereco)
    await expect(page.getByTestId(pronta)).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('.sinal-onda')).toHaveCount(0)

    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await comFlags(page, { visual_sinal: true })
    await page.reload()
    await expect(page.getByTestId(pronta).locator('.sinal-onda')).toBeVisible({ timeout: 60_000 })
    /* Nunca recebe toque nem faz a tela rolar de lado. */
    await expect(page.locator('.sinal-onda')).toHaveCSS('pointer-events', 'none')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}
