/**
 * A PORTA NO SINAL (flag `visual_sinal`): entrar, criar conta, recuperar e o segundo fator na casca de partículas, no
 * computador e no celular, sem rolagem de lado e sem erro de página.
 */
import { expect, test } from '@playwright/test'

import { comFlags } from '../e2e/_interprete'

for (const tamanho of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`${tamanho.width} px: os modos da porta e o segundo fator`, async ({ page }) => {
    test.slow()
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await page.setViewportSize(tamanho)
    await comFlags(page, { visual_sinal: true })
    await page.goto('/')
    await page.getByTestId('avatar-da-conta').click({ timeout: 60_000 })
    await page.getByRole('button', { name: 'Entrar ou criar conta' }).first().click()

    const porta = page.getByTestId('login-do-quest')
    await expect(porta).toHaveClass(/st-porta/)
    const cabe = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

    await porta.getByRole('button', { name: 'Criar uma conta' }).click()
    await expect(porta.getByRole('heading', { name: 'Criar conta' })).toBeVisible()
    await expect(porta.locator('#auth-confirma')).toBeVisible()
    expect(await cabe()).toBe(true)

    await porta.locator('.qen-rodape').getByRole('button', { name: 'Entrar' }).click()
    await porta.getByRole('button', { name: 'Esqueci' }).click()
    await expect(porta.getByRole('heading', { name: 'Recuperar senha' })).toBeVisible()
    await expect(porta.getByRole('group', { name: 'O Frasy por dentro' })).toHaveCount(0)
    await porta.getByRole('button', { name: 'Voltar ao login' }).click()

    await porta.locator('#auth-email').fill('e2e-2fa@babel.test')
    await porta.locator('#auth-senha').fill('senha-errada-1')
    await porta.locator('form button[type=submit]').click()
    await expect(porta.getByRole('alert')).toBeVisible()
    await porta.locator('#auth-senha').fill('senha-e2e-123')
    await porta.locator('form button[type=submit]').click()

    const fator = page.getByTestId('segundo-fator-do-quest')
    await expect(fator).toHaveClass(/st-porta/, { timeout: 30_000 })
    await fator.locator('#mfa-login-codigo').fill('123456')
    await fator.getByRole('button', { name: 'Confirmar' }).click()
    await expect(fator).toHaveCount(0, { timeout: 30_000 })
    expect(await cabe()).toBe(true)
    expect(erros).toEqual([])
  })
}
