import { expect, type Page, test } from '@playwright/test'

import { falar, iniciarCaptura } from './_captura'
import { comFlags } from './_interprete'

/**
 * O AO VIVO COM FOCO NA LEGENDA (flag `visual_sinal`, pedido do dono de 26/12/2026): o painel das palavras se recolhe e fica
 * assim, a frase tocada vem contada em figuras e a palavra traz a dela.
 */
test.use({
  viewport: { width: 1440, height: 810 },
  permissions: ['microphone'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--auto-select-desktop-capture-source=Entire screen',
      ...(process.env.FOTOS_DOS_PAINEIS
        ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
        : []),
    ],
  },
})
test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'a largura é a do próprio teste')
  await page.route(/huggingface\.co|hf\.co|cdn-lfs/, (r) => r.abort())
})

async function foto(page: Page, nome: string) {
  if (!process.env.FOTOS_DOS_PAINEIS) return
  await page.waitForTimeout(2500)
  await page.screenshot({ path: `${process.env.FOTOS_DOS_PAINEIS}/${nome}.png` })
}

const FALAS = [
  'We went home early yesterday.',
  'The dog is sleeping near the window.',
  'She bought bread and a red apple at the market.',
]

test('recolher o painel dá a tela à legenda, e a escolha fica guardada', async ({ page }) => {
  test.slow()
  await comFlags(page, { visual_sinal: true })
  await page.goto('/capturar')
  await iniciarCaptura(page)
  await falar(page, FALAS)
  const palavras = page.getByRole('complementary', { name: 'Palavras desta captura' })
  const legenda = page.locator('.st-lad')
  await expect(palavras).toBeVisible()
  await foto(page, 'foco-1-aberto')
  const antes = (await legenda.boundingBox())!
  await palavras.getByRole('button', { name: 'Esconder as palavras' }).click()
  await expect(palavras).toHaveCount(0)
  expect((await legenda.boundingBox())!.width).toBeGreaterThan(antes.width * 1.2)
  expect(await page.evaluate(() => localStorage.getItem('sinal:vivo:palavras'))).toBe('0')
  await foto(page, 'foco-2-recolhido')
  await page.getByRole('button', { name: 'Letra gigante' }).click()
  expect((await legenda.boundingBox())!.height).toBeGreaterThan(400)
  await page.getByRole('button', { name: 'Letra gigante' }).click()
  await page.getByRole('button', { name: 'Mostrar palavras' }).click()
  await expect(palavras).toBeVisible()
})

test('a frase tocada vem em figuras, e a palavra traz a dela', async ({ page }) => {
  test.slow()
  await comFlags(page, { visual_sinal: true })
  await page.goto('/capturar')
  await iniciarCaptura(page)
  await falar(page, FALAS)
  await page.locator('.st-lad .atual, .st-lad .q-linha-da-fala').last().hover()
  await page.locator('.st-lad').locator('.q-acoes-da-fala button').last().click()
  const painel = page.locator('.painel-da-frase')
  await expect(painel).toBeVisible()
  const figuras = painel.getByTestId('figuras-da-frase').getByRole('button')
  await expect(figuras).toHaveCount(5)
  /* Com três colunas a legenda apertava: as palavras dão lugar ao painel da frase. */
  await expect(page.locator('.st-pal1')).toBeHidden()
  /* O degradê do topo das páginas é da cor da página: por cima do painel virava uma faixa escura. */
  await expect(page.locator('.px-borda')).toBeHidden()
  /* "Ir para a fala atual" não cobre a fala. */
  const irPara = page.locator('.q-ir-para-o-fim')
  if (await irPara.count()) {
    const [b, f] = [(await irPara.boundingBox())!, (await page.locator('.st-lad .atual .q-t').last().boundingBox())!]
    expect(b.x).toBeGreaterThan(f.x + 200)
  }
  await foto(page, 'foco-3-frase')
  await figuras.filter({ hasText: 'bread' }).click()
  await expect(painel.locator('canvas.s-figura')).toBeVisible()
  await expect(painel.locator('.folha-pal')).toHaveText('bread')
  await foto(page, 'foco-4-palavra')
})

test('a janela flutuante: a fala de agora é a maior, com a figura do que se diz', async ({ page, context }) => {
  test.slow()
  await comFlags(page, { visual_sinal: true, legenda_flutuante_v2: true })
  await page.goto('/capturar')
  await iniciarCaptura(page)
  await falar(page, FALAS.slice(0, 2))
  const abriu = context.waitForEvent('page')
  await page.getByRole('button', { name: 'Legenda flutuante' }).click()
  const pip = await abriu
  await expect(pip.locator('.le-item')).toHaveCount(2, { timeout: 20_000 })
  await falar(page, [FALAS[2]])
  await expect(pip.locator('.le-item')).toHaveCount(3)
  expect(await pip.evaluate(() => document.documentElement.dataset.visual)).toBe('sinal')
  const letra = (n: number) =>
    pip
      .locator('.le-item .le-o')
      .nth(n)
      .evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
  expect(await letra(2)).toBeGreaterThan((await letra(1)) * 1.4)
  await expect(pip.locator('.le-figura canvas')).toBeVisible({ timeout: 15_000 })
  /* A figura não cobre a fala. */
  const [f, x] = [
    (await pip.locator('.le-figura').boundingBox())!,
    (await pip.locator('.le-item').last().boundingBox())!,
  ]
  expect(f.x).toBeGreaterThanOrEqual(x.x + x.width - 1)
  if (process.env.FOTOS_DOS_PAINEIS) {
    for (const [n, width, height, tema] of [
      ['medio', 556, 330, 'dark'],
      ['padrao', 480, 270, 'light'],
      ['pequeno', 340, 190, 'dark'],
      ['grande', 680, 400, 'light'],
    ] as const) {
      await page.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), tema)
      await pip.setViewportSize({ width, height })
      await falar(page, [n === 'medio' ? 'The fox is hiding behind that big tree.' : FALAS[2]])
      await pip.waitForTimeout(3500)
      await pip.screenshot({ path: `${process.env.FOTOS_DOS_PAINEIS}/foco-5-${n}.png` })
    }
  }
})
