import path from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { falar, iniciarCaptura } from './_captura'
import { fecharSobreposicoes } from './_helpers'
import { comecarFalando, comFlags, falsos, fase, porToque, semModelos } from './_interprete'
import { vozDeMentira } from './_livro'

/**
 * AS PARTÍCULAS VIRAM O QUE ESTÁ SENDO DITO (flag `visual_sinal`; protótipo "Frasy Sinal"): no audiolivro, na legenda ao
 * vivo e na conversa. O palco é um canvas; o que se confere é o desenho pedido (`data-desenho`), que existe com ou sem
 * WebGL 2.
 */
const FABULAS = path.resolve('tests', 'fixtures', 'livros', 'fabulas-cc0.epub')
const desenho = /^palavra:\d+$/

test.use({
  viewport: { width: 1280, height: 720 },
  permissions: ['microphone'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--auto-select-desktop-capture-source=Entire screen',
      /* As fotos (`FOTOS_DOS_PAINEIS`) pedem as partículas de verdade. */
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
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${process.env.FOTOS_DOS_PAINEIS}/${nome}.png` })
}

async function abrirFabulas(page: Page) {
  await page.addInitScript(vozDeMentira)
  await comFlags(page, { visual_sinal: true })
  await page.goto('/leitor')
  await expect(page.getByTestId('estante')).toBeVisible({ timeout: 60_000 })
  await page.getByTestId('abrir-arquivo').setInputFiles(FABULAS)
  await expect(page.locator('[data-testid=leitor][data-estado=pronto]')).toBeVisible({ timeout: 30_000 })
  await fecharSobreposicoes(page)
}

test('audiolivro: a narração desenha a palavra lida, e dá para esconder', async ({ page }) => {
  test.slow()
  await abrirFabulas(page)
  await expect(page.getByTestId('palco-do-audiolivro')).toHaveCount(0)
  await page.getByTestId('leitor-ouvir').click()
  const palco = page.getByTestId('palco-do-audiolivro')
  await expect(palco).toBeVisible()
  /* "The Fox and the Grapes": a segunda frase da página. */
  await page.getByRole('button', { name: 'Próxima frase' }).click()
  await expect(palco.getByTestId('palavra-do-palco')).toHaveText('fox', { timeout: 15_000 })
  await expect(palco.locator('[data-cena-sinal]')).toHaveAttribute('data-desenho', desenho)
  await expect(palco.getByTestId('palavra-do-palco')).toHaveText('grapes', { timeout: 15_000 })

  await palco.getByRole('button', { name: 'Esconder os desenhos' }).click()
  await expect(palco).toHaveCount(0)
  await page.getByRole('button', { name: /Voz e modo/ }).click()
  await page.getByLabel('Desenhar o que está sendo lido').check()
  await page.getByRole('button', { name: 'Fechar o painel' }).click()
  await expect(palco).toBeVisible()
})

test('ao vivo: a palavra que acabou de ser dita toma o palco e o cartão', async ({ page }) => {
  test.slow()
  await comFlags(page, { visual_sinal: true })
  await page.goto('/capturar')
  await iniciarCaptura(page)
  await falar(page, ['The dog is sleeping near the window.'])
  const palavras = page.getByRole('complementary', { name: 'Palavras desta captura' })
  await expect(palavras.locator('.st-pcd > b')).toHaveText('dog', { timeout: 15_000 })
  await expect(palavras.locator('[data-cena-sinal]')).toHaveAttribute('data-desenho', desenho)
  await foto(page, 'ao-vivo')
})

test('conversa: o lado de quem falou vira o objeto da fala', async ({ page }) => {
  test.slow()
  await porToque(page)
  await falsos(page, { fraseEmPt: 'o cachorro quer água' })
  await comFlags(page, { visual_sinal: true })
  await semModelos(page)
  await page.goto('/interprete')
  await fecharSobreposicoes(page)
  await comecarFalando(page, /Falar em Português/)
  await expect(fase(page).locator('.st-duo-onda')).toHaveAttribute('data-desenho', desenho, { timeout: 20_000 })
  await foto(page, 'conversa')
})

test('sem WebGL 2: o Início mostra a cena parada no lugar do vazio', async ({ page }) => {
  await page.addInitScript(() => {
    const antes = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, ...resto: unknown[]) {
      return tipo.startsWith('webgl') ? null : (antes as (...a: unknown[]) => unknown).call(this, tipo, ...resto)
    } as typeof antes
  })
  await comFlags(page, { visual_sinal: true })
  await page.goto('/')
  const cena = page.getByTestId('inicio-do-sinal').locator('canvas.s-parada')
  await expect(cena).toBeVisible({ timeout: 60_000 })
  expect((await cena.boundingBox())!.height).toBeGreaterThan(100)
})
