import { expect, type Page, test } from '@playwright/test'

import { abrirJogo, fecharPar, fimDaRodada, paresDaMemoria, semExplicacao } from './_jogos'

/**
 * O ESTILO NA EDIÇÃO ESTÁTICA (sem servidor, banco limpo): todo tema se veste com um toque, sem convite de "versão completa",
 * e a escolha sobrevive a recarregar. E a rodada termina na tela de fim, sem nada abrindo por cima dela: as recompensas
 * (baú, conquista, maestria) saíram do app em 27/12/2026.
 */
async function entrar(page: Page, rota: string) {
  await page.goto(rota)
  await expect(page.getByRole('main')).toBeVisible({ timeout: 20_000 })
  const pular = page.getByRole('button', { name: 'Pular apresentação' })
  if (await pular.isVisible().catch(() => false)) {
    await pular.click()
    await page.getByRole('button', { name: /Começar/ }).click()
  }
}

test('o Estilo abre inteiro, veste com um toque e guarda no aparelho', async ({ page }) => {
  await entrar(page, '/estilo')
  await expect(page.getByTestId('estilo')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Disponível na versão completa')).toHaveCount(0)
  await page.locator('.st-temas button[data-px-tema="aurora"]').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'aurora')
  await page.reload()
  await expect(page.getByTestId('estilo')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'aurora')
})

test('Memória com 3 estrelas: a tela de fim é a última coisa da rodada', async ({ page }) => {
  await semExplicacao(page, ['memory'])
  await abrirJogo(page, 'memory')
  const { pares, cartas } = await paresDaMemoria(page)
  expect(pares.length * 2, 'todos os pares da mesa identificados').toBe(cartas)
  for (const par of pares) await fecharPar(page, par)
  const fim = fimDaRodada(page)
  await expect(fim).toBeVisible({ timeout: 15_000 })
  await expect(fim.getByRole('img', { name: '3 de 3 estrelas' })).toBeVisible()
  expect(Number(await fim.locator('[data-xp-da-rodada]').getAttribute('data-xp-da-rodada'))).toBeGreaterThan(0)
  await page.waitForTimeout(2500)
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(fim.getByRole('button', { name: /Voltar aos jogos/ })).toBeVisible()
})
