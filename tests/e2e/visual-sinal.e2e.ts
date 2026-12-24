import { expect, test } from '@playwright/test'

import { comFlags } from './_interprete'

/** O DESENHO DO SINAL (flag `visual_sinal`): com ela, o menu com nomes e o palco; sem ela, o app de antes. */
test('sem a flag, nada do Sinal', async ({ page }) => {
  await comFlags(page, {})
  await page.goto('/')
  await expect(page.getByTestId('inicio-do-quest')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('.sinal-palco, [data-testid=cabecalho-do-sinal], [data-cena-sinal]')).toHaveCount(0)
})

for (const tamanho of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`com a flag, ${tamanho.width} px: o menu leva às seis telas e nada fica sem porta`, async ({ page }) => {
    await page.setViewportSize(tamanho)
    await comFlags(page, { visual_sinal: true })
    await page.goto('/')
    const menu = page.getByTestId('cabecalho-do-sinal').getByRole('navigation')
    await expect(page.getByTestId('inicio-do-sinal')).toBeVisible({ timeout: 60_000 })
    await expect(menu.getByRole('button')).toHaveCount(6)

    for (const [nome, endereco] of [
      [/^Jogar/, /\/jogar/],
      [/^Biblioteca/, /\/biblioteca/],
      [/^Cartões/, /\/cartoes/],
      [/^Ao vivo/, /\/capturar/],
      [/^Início/, /\/$/],
    ] as const) {
      await menu.getByRole('button', { name: nome }).click()
      await expect(page).toHaveURL(endereco)
      await expect(menu.getByRole('button', { name: nome })).toHaveAttribute('aria-current', 'page')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }

    /* O que não tem nome no alto mora no menu da conta. */
    await page.getByTestId('avatar-da-conta').click()
    const conta = page.getByTestId('painel-da-conta')
    for (const id of ['settings', 'profile', 'loja', 'planos', 'ajuda', 'sobre'])
      await expect(conta.locator(`[data-destino=${id}]`)).toHaveCount(1)
    await expect(conta.getByRole('button', { name: 'Perguntar ao assistente' })).toHaveCount(1)
  })
}

test('livros: o primeiro toque põe o livro na vitrine, o segundo abre', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await comFlags(page, { visual_sinal: true })
  await page.goto('/livros')
  const vitrine = page.getByTestId('livro-em-vista')
  await expect(vitrine).toBeVisible({ timeout: 60_000 })
  const segundo = page.locator('.lv-cartao').nth(1)
  const titulo = (await segundo.locator('b').textContent())!
  await segundo.click()
  await expect(vitrine.getByRole('heading')).toHaveText(titulo)
  await expect(segundo).toHaveAttribute('aria-pressed', 'true')
  await segundo.click()
  await expect(page.getByTestId('livro-detalhe')).toBeVisible()
  await expect(page.getByTestId('ler-livro')).toBeVisible()
})
