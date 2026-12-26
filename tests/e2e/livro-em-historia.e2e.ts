import { expect, type Page, test } from '@playwright/test'

import { comFlags } from './_interprete'

/**
 * O LIVRO EM HISTÓRIA ANIMADA (flag `livro_em_historia`), de ponta a ponta com o pacote de verdade: escolher o episódio,
 * a voz acender as palavras, as interações, o jogo, guardar uma palavra, seguir e retomar. O desenho em si não é conferido
 * (o Chromium dos testes pode não ter WebGL 2): a história tem de funcionar com ele ou sem ele.
 */
const ALICE = '/livros/se-lewis-carroll-alices-adventures-in-wonderland-john-tenniel'

test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } })

async function abrirHistoria(page: Page) {
  await page.goto(ALICE)
  await page.getByTestId('ver-historia').click()
  await expect(page.getByTestId('historia-menu')).toBeVisible({ timeout: 60_000 })
}

/** Vai até o trecho pelo botão, como a pessoa iria. */
async function irAoTrecho(page: Page, n: number) {
  const conta = page.locator('.hq-conta')
  for (;;) {
    const agora = Number((await conta.innerText()).split(' ')[0])
    if (agora === n) return
    await page.getByRole('button', { name: agora < n ? 'Próximo trecho' : 'Trecho anterior' }).click()
  }
}

test('flag desligada: a página do livro é a de antes', async ({ page }) => {
  await comFlags(page, {})
  await page.goto(ALICE)
  await expect(page.getByTestId('ler-livro')).toBeVisible()
  await expect(page.getByTestId('ver-historia')).toHaveCount(0)
})

test('o episódio inteiro: voz, interação, jogo, palavra guardada e o próximo', async ({ page }) => {
  test.setTimeout(180_000)
  await comFlags(page, { livro_em_historia: true })
  await abrirHistoria(page)
  await expect(page.getByTestId('historia-menu').getByRole('listitem')).toHaveCount(4)
  await page.getByRole('button', { name: /Atrás do coelho/ }).click()

  await test.step('a voz acende as palavras', async () => {
    await expect(page.locator('.hq-original .dita').nth(4)).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('.hq-aviso')).toHaveCount(0)
  })

  await test.step('pescar a palavra certa', async () => {
    await irAoTrecho(page, 18)
    await page.locator('.hq-peixe', { hasText: 'well' }).click({ force: true })
    await expect(page.locator('.hq-desafio')).toHaveText('Isso! well é poço.')
  })

  await test.step('o jogo de cinco rodadas', async () => {
    await irAoTrecho(page, 26)
    await page.getByRole('button', { name: 'Próximo trecho' }).click()
    for (let r = 1; r <= 5; r++) {
      await expect(page.locator('.hq-passos')).toHaveAttribute('aria-label', `Rodada ${r} de 5`, { timeout: 30_000 })
      await page.locator('.hq-opcoes button:enabled').first().click()
      await expect(page.locator('.hq-veredito')).toHaveText(/^(Isso!|Quase\.) .+ é .+\.$/)
    }
  })

  await test.step('o fim guarda a palavra e leva ao próximo', async () => {
    const fim = page.getByTestId('historia-fim')
    await expect(fim).toBeVisible({ timeout: 30_000 })
    await expect(fim).toContainText('Acertos durante a leitura: 1.')
    const palavra = fim.getByRole('button', { name: /rabbit/ })
    await palavra.click()
    await expect(palavra).toHaveAttribute('aria-pressed', 'true')
    await fim.getByRole('button', { name: /Próximo: A queda sem fim/ }).click()
    await expect(page.locator('.hq-topo')).toContainText('Episódio 2')
  })

  await test.step('fechar e retomar', async () => {
    await irAoTrecho(page, 3)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('historia')).toHaveCount(0)
    await page.getByTestId('ver-historia').click()
    await expect(page.getByTestId('historia-menu')).toContainText('Continuar do trecho 3', { timeout: 60_000 })
  })
})

test('os controles cabem na tela e o foco não sai da história', async ({ page }) => {
  await comFlags(page, { livro_em_historia: true })
  await abrirHistoria(page)
  await page.getByRole('button', { name: /Atrás do coelho/ }).click()
  const largura = page.viewportSize()!.width
  for (const b of await page.locator('.hq-botoes button').all()) {
    const c = (await b.boundingBox())!
    expect(c.x).toBeGreaterThanOrEqual(0)
    expect(c.x + c.width).toBeLessThanOrEqual(largura)
    expect(Math.min(c.width, c.height)).toBeGreaterThanOrEqual(44)
  }
  for (let i = 0; i < 40; i++) await page.keyboard.press('Tab')
  expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid=historia]'))).toBe(true)
})

test('o capítulo 2: trocar no menu, ler e voltar nele depois', async ({ page }) => {
  await comFlags(page, { livro_em_historia: true })
  await abrirHistoria(page)
  await page.getByRole('button', { name: 'Capítulo 2' }).click()
  await expect(page.getByTestId('historia-menu').getByRole('listitem')).toHaveCount(5, { timeout: 60_000 })
  await page.getByRole('button', { name: /Cada vez maior/ }).click()
  await irAoTrecho(page, 3)
  await page.getByTestId('historia-fechar').click()

  await page.getByTestId('ver-historia').click()
  await expect(page.getByRole('button', { name: 'Capítulo 2' })).toHaveAttribute('aria-pressed', 'true', {
    timeout: 60_000,
  })
  await expect(page.getByText('Continuar do trecho 3')).toBeVisible()
})

test('a lista de episódios deixa espaço para o desenho, com oito episódios ou no celular', async ({ page }) => {
  await comFlags(page, { livro_em_historia: true })
  for (const [width, height, minimo] of [
    [1280, 720, 230],
    [390, 844, 380],
  ]) {
    await page.setViewportSize({ width, height })
    await abrirHistoria(page)
    await page.getByRole('button', { name: 'Capítulo 12' }).click()
    await expect(page.getByTestId('historia-menu').getByRole('listitem')).toHaveCount(8, { timeout: 60_000 })
    const folha = (await page.getByTestId('historia-menu').boundingBox())!
    expect(folha.y).toBeGreaterThan(minimo)
    expect(folha.y + folha.height).toBeLessThanOrEqual(height)
    await page.getByTestId('historia-fechar').click()
  }
})

test('sem WebGL 2: a cena vira imagem parada e o toque no desenho continua valendo', async ({ page }) => {
  await page.addInitScript(() => {
    const antes = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, ...resto: unknown[]) {
      return tipo.startsWith('webgl') ? null : (antes as (...a: unknown[]) => unknown).call(this, tipo, ...resto)
    } as typeof antes
  })
  await comFlags(page, { livro_em_historia: true })
  await abrirHistoria(page)
  await expect(page.getByTestId('historia-parada').locator('.cena')).toBeVisible()
  await page.getByRole('button', { name: /Atrás do coelho/ }).click()
  await expect(page.getByTestId('historia-parada').locator('.cena')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Bagunçar' })).toHaveCount(0)
})
