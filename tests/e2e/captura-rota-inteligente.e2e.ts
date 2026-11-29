import { expect, test } from '@playwright/test'

import { botaoEncerrar, falar, iniciarCaptura } from './_captura'
import { abrirTela, clicarRobusto } from './_helpers'

/**
 * A CAPTURA COM A FLAG `rota_inteligente` (openspec `rota-inteligente-valendo` 1.3), nos dois estados. Provas: a captura
 * começa, as falas chegam à tela e o app não quebra, com a política decidindo (ligada) e com a rota de hoje (desligada). A
 * decisão fina (tabela aparelho × plano × tarefa × estado) está em `tests/rota-inteligente-valendo.test.ts`; aqui se prova que a
 * flag chega ao pipeline de verdade e não derruba a captura. Nenhum modelo é baixado (as falas vêm da bancada da tela).
 */
test.use({
  permissions: ['microphone'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--auto-select-desktop-capture-source=Entire screen',
    ],
  },
})

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'a decisão da rota não depende da largura')
  await page.route(/huggingface\.co|hf\.co|cdn-lfs/, (r) => r.abort())
})

for (const ligada of [false, true]) {
  test(`captura com a flag rota_inteligente ${ligada ? 'LIGADA' : 'desligada'}: inicia, mostra a fala e encerra`, async ({
    page,
  }) => {
    test.slow()
    await page.route('**/api/flags', (r) =>
      r.fulfill({ json: { flags: ligada ? { rota_inteligente: { ligada: true } } : {} } }),
    )
    const erros: string[] = []
    // O WebSocket do HMR do Vite não abre neste ambiente e não é do app.
    page.on('pageerror', (e) => {
      if (!/WebSocket closed without opened/.test(e.message)) erros.push(e.message)
    })
    await abrirTela(page, '/capturar')
    await iniciarCaptura(page)
    await falar(page, ['the weather is nice today'], 'en')
    await expect(page.getByText('the weather is nice today').first()).toBeVisible({ timeout: 15_000 })
    await expect(botaoEncerrar(page)).toBeVisible()
    expect(erros, 'nenhum erro não tratado na página').toEqual([])
  })
}

test('"Testar sem internet": com a rede cortada (context.setOffline), a legenda segue no aparelho', async ({
  page,
  context,
}) => {
  test.slow()
  await abrirTela(page, '/capturar')
  await iniciarCaptura(page)
  await context.setOffline(true)
  await falar(page, ['we keep going without internet'], 'en')
  await expect(page.getByText('we keep going without internet').first()).toBeVisible({ timeout: 15_000 })
  // O teste da própria folha também liga o modo sem rede, sem desligar o wi-fi.
  await context.setOffline(false)
  await clicarRobusto(page, page.getByTestId('chip-de-estado'))
  const painel = page.getByTestId('painel-de-processamento')
  await painel.getByRole('button', { name: 'Como isto funciona' }).click()
  const folha = page.getByTestId('como-isto-funciona')
  await folha.getByRole('button', { name: 'Testar sem internet' }).click()
  await expect(folha.getByText(/Teste ligado: a legenda e a tradução ficam só neste aparelho/)).toBeVisible()
  await expect(folha.getByRole('button', { name: 'Voltar à internet' })).toBeVisible()
  await falar(page, ['and still no cloud here'], 'en')
  await expect(page.getByText('and still no cloud here').first()).toBeVisible({ timeout: 15_000 })
})
