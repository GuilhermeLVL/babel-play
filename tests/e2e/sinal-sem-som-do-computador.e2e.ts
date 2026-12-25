/**
 * O AO VIVO NO SAFARI (flag `visual_sinal`): o navegador não entrega o som do computador. Antes de começar, o botão diz que é
 * pelo microfone; gravando, a tela diz por que o vídeo não vira legenda. No Chrome nada disso aparece (25/12/2026).
 */
import { expect, test } from '@playwright/test'

import { botaoIniciar, falar, iniciarCaptura } from './_captura'
import { assentar, fecharSobreposicoes } from './_helpers'
import { comFlags } from './_interprete'

const SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'

test.use({
  permissions: ['microphone'],
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
})
test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'no celular a captura já é só pelo microfone')
  await page.route(/huggingface\.co|\.hf\.co|cdn-lfs/, (r) => r.abort())
  await page.addInitScript(() => localStorage.setItem('app_theme', 'sinal'))
  await comFlags(page, { visual_sinal: true })
})

test.describe('no Safari', () => {
  test.use({ userAgent: SAFARI })
  test('avisa antes e durante, e o aviso sai quando a legenda chega', async ({ page }) => {
    await page.goto('/capturar')
    await expect(botaoIniciar(page)).toHaveText('Começar pelo microfone', { timeout: 60_000 })
    await iniciarCaptura(page)
    const aviso = page.getByTestId('so-pelo-microfone')
    await expect(aviso).toContainText('Chrome ou no Edge')
    if (process.env.FOTOS_DOS_PAINEIS)
      await page.screenshot({ path: `${process.env.FOTOS_DOS_PAINEIS}/safari-gravando.png` })
    await page.locator('.ex-selo').click()
    const painel = page.locator('.pp-pop')
    await expect(painel).toBeVisible()
    const caixa = await painel.boundingBox()
    expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(1280)
    if (process.env.FOTOS_DOS_PAINEIS)
      await page.screenshot({ path: `${process.env.FOTOS_DOS_PAINEIS}/safari-painel.png` })
    await page.keyboard.press('Escape')
    await falar(page, ['The train leaves at nine.'])
    await expect(aviso).toHaveCount(0)
  })
})

test('no Chrome: o convite é o som do computador, sem aviso', async ({ page }) => {
  await page.goto('/capturar')
  await expect(botaoIniciar(page)).toHaveText('Começar', { timeout: 60_000 })
  await assentar(page)
  await fecharSobreposicoes(page)
  await expect(page.getByTestId('so-pelo-microfone')).toHaveCount(0)
})
