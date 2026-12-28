/**
 * ABRIR O APP COM CONTA NÃO ESPERA À TOA (28/12/2026). O App armava duas vezes a espera da proteção de menor, e todo
 * carregamento com conta parava 4 s, até o teto, com a resposta já na mão. E quem clicava em "Entrar" no site já conectado caía
 * no Início sem explicação.
 */
import { expect, test } from '@playwright/test'

import { comFlags } from '../e2e/_interprete'

test('sem conta, "Entrar" fica no cabeçalho; com conta, o app abre direto e diz que já está conectado', async ({
  page,
}) => {
  test.slow()
  await comFlags(page, { visual_sinal: true, navegacao_simples: true })
  await page.route('**/api/me/idade', (r) =>
    r.fulfill({
      json: {
        nascimentoInformado: true,
        faixa: 'adulto',
        protegido: false,
        exigeResponsavel: false,
        exigeConsentimentoEspecifico: false,
        vinculo: { estado: 'nenhum' },
        restrita: false,
      },
    }),
  )
  await page.goto('/')
  await page.getByTestId('entrar-no-cabecalho').click({ timeout: 60_000 })
  const porta = page.getByTestId('login-do-quest')
  await porta.locator('#auth-email').fill('e2e@babel.test')
  await porta.locator('#auth-senha').fill('senha-e2e-123')
  await porta.locator('form button[type=submit]').click()
  await expect(porta).toHaveCount(0, { timeout: 30_000 })

  let respondeu = 0
  let seguiu = 0
  page.on('requestfinished', (r) => {
    if (r.url().endsWith('/api/me/idade')) respondeu ||= Date.now()
  })
  page.on('request', (r) => {
    if (/\/api\/(settings|sessions|me)$/.test(new URL(r.url()).pathname) && respondeu) seguiu ||= Date.now()
  })
  await page.goto('/?entrar=login')
  await expect.poll(() => seguiu, { timeout: 30_000 }).toBeGreaterThan(0)
  expect(seguiu - respondeu).toBeLessThan(2500)
  await expect(page.getByText('Você já está conectado à sua conta.')).toBeVisible({ timeout: 30_000 })
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByTestId('login-do-quest')).toHaveCount(0)
})
