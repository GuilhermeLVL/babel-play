import { expect, test } from '@playwright/test'

import { semearCartoes } from './_fixtures'
import { comFlags } from './_interprete'

/* A suíte divide um banco só: a recompensa que outro teste ganhou (5 sessões, um nível) abre por cima de qualquer tela. */
test.beforeEach(async ({ page }) => {
  await page.addLocatorHandler(page.locator('dialog[open] .recompensa'), () =>
    page.getByRole('button', { name: 'Resgatar e continuar' }).click(),
  )
})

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

test('livros: tocar numa capa põe o livro na vitrine, com o Ler ao lado', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await comFlags(page, { visual_sinal: true })
  await page.goto('/livros')
  const capa = page.locator('.st-cp').nth(1)
  await expect(capa).toBeVisible({ timeout: 60_000 })
  const titulo = (await capa.locator('b').textContent())!
  await capa.click()
  await expect(page.locator('.st-vp').getByRole('heading')).toHaveText(titulo)
  await expect(page.locator('.st-vp').getByRole('button', { name: /^(Ler|Continuar a ler)$/ })).toBeVisible()
})

/** A MESA DOS JOGOS: uma rodada inteira de Memória, do convite ao fim, com o placar no alto. */
test('jogar: a rodada acontece na mesa e termina com os números', async ({ page }) => {
  test.slow()
  /* A rodada pede quatro palavras: o banco pode estar vazio. */
  await semearCartoes()
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.addInitScript(() => localStorage.setItem('babel_tour_memory', '1'))
  await comFlags(page, { visual_sinal: true })
  await page.goto('/jogar')
  await page.locator('#grade-de-jogos [data-jogo=memory]').click({ timeout: 60_000 })
  await page.getByTestId('jogar-este').click()
  const mesa = page.locator('[data-jogo-na-mesa=memory]')
  await expect(mesa).toBeVisible({ timeout: 30_000 })
  await expect(mesa.locator('[data-pj=pontos]')).toHaveText('0')

  const pares = await mesa.locator('.carta').evaluateAll((cs) => cs.map((c) => (c as HTMLElement).dataset.par!))
  for (const par of new Set(pares)) {
    for (const i of pares.flatMap((p, k) => (p === par ? [k] : []))) await mesa.locator('.carta').nth(i).click()
    await expect(mesa.locator(`.carta.par[data-par="${par}"]`)).toHaveCount(2)
  }
  await expect(page.locator('[data-fim-da-rodada=memory]')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('[data-fim-da-rodada=memory] h2')).toHaveText('Rodada perfeita.')
})

/** O CORREDOR: escolher a faixa pela tecla, correr até a porta e ver a resposta; a pista não segura a rodada. */
test('jogar: no Corredor a pessoa muda de faixa, passa pela porta e segue para a próxima', async ({ page }) => {
  test.slow()
  await semearCartoes()
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.addInitScript(() => localStorage.setItem('babel_tour_corredor', '1'))
  await comFlags(page, { visual_sinal: true })
  await page.goto('/jogar')
  await page.locator('#grade-de-jogos [data-jogo=corredor]').click({ timeout: 60_000 })
  await page.getByTestId('jogar-este').click()
  const mesa = page.locator('[data-jogo-na-mesa=corredor]')
  const portas = mesa.getByRole('group', { name: 'Portas' }).getByRole('button')
  await expect(portas.first()).toBeEnabled({ timeout: 30_000 })
  await page.keyboard.press('ArrowLeft')
  await expect(portas.first()).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowUp')
  await expect(mesa.locator('.corredor-portas .certa')).toHaveCount(1)
  await expect(mesa.locator('[data-pj=rotulo]')).toHaveText(/^1 de \d+ portas$/)
  await expect(portas.first()).toBeEnabled({ timeout: 10_000 })
})

test('conversar: a tela pronta e os ajustes, com os mesmos recursos de antes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await comFlags(page, { visual_sinal: true })
  await page.goto('/interprete')
  const pronta = page.getByTestId('conversa-pronta')
  await expect(pronta).toBeVisible({ timeout: 60_000 })
  await pronta.getByTestId('ajustes-da-conversa').click()
  await expect(page.getByTestId('voz-em-uso')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Trocar os lados' })).toBeVisible()
  await page.keyboard.press('Escape')
  await pronta.getByTestId('modo-legendar').click()
  await expect(page).toHaveURL(/\/capturar/)
})
