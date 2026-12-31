import { expect, test } from '@playwright/test'

import { comFlags } from './_interprete'

/** "MONTE O SEU" (openspec `movimento-por-tema`): trocar uma peça, vê-la guardada depois de recarregar, e voltar ao do tema. */
test('monta o próprio jeito, ele fica guardado e um botão volta ao do tema', async ({ page }) => {
  test.slow()
  await comFlags(page, { visual_sinal: true })
  await page.goto('/estilo')
  const abrir = () => page.getByRole('button', { name: 'Monte o seu', exact: true }).click({ timeout: 60_000 })
  await abrir()
  const linhas = page.locator('.st-monte > li > button')
  await expect(linhas).toHaveCount(8)
  const voltar = page.getByRole('button', { name: 'Voltar ao do tema' })
  await expect(voltar).toBeDisabled()

  const menu = page.locator('[data-peca="marca"]')
  await menu.click()
  await expect(page.locator('.st-monte [aria-expanded="true"]')).toHaveCount(1)
  await expect(page.locator('[data-previa="marca"]')).toBeVisible()
  await page.locator('#peca-marca [data-op="salta"]').click()
  await expect(menu).toContainText('Salta')

  await page.reload()
  await abrir()
  await expect(menu.locator('[data-sua]')).toHaveText('Salta')
  await voltar.click()
  await expect(menu.locator('[data-sua]')).toHaveCount(0)
  await expect(voltar).toBeDisabled()
})
