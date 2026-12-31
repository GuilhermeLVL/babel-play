import { expect, test } from '@playwright/test'

import { fecharSobreposicoes } from './_helpers'
import { comFlags } from './_interprete'

/** MENOS PASSOS (openspec `abrir-rapido-e-menos-passos`, flag `visual_sinal`): a ficha na estante, os Ajustes com busca, o "Continuar". */
test.use({ viewport: { width: 1280, height: 720 } })
test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'a largura é a do próprio teste')
  await page.addInitScript(() => localStorage.setItem('frasy.guia', '0'))
  await comFlags(page, { visual_sinal: true, navegacao_simples: true })
})

test('a ficha do livro abre por cima da estante, e fechar devolve a busca como estava', async ({ page }) => {
  await page.goto('/livros')
  const busca = page.getByTestId('busca-de-livros')
  await expect(busca).toBeVisible({ timeout: 60_000 })
  await fecharSobreposicoes(page)
  await busca.fill('alice')
  await page.getByTestId('sobre-o-livro').click()
  const ficha = page.getByRole('dialog', { name: 'Sobre o livro' })
  await expect(ficha.getByRole('heading', { level: 1 })).toContainText('Alice')
  await expect(page).toHaveURL(/\/livros\/[^/]+$/)
  /* A estante segue atrás, à vista. */
  await expect(page.getByTestId('ler-da-vitrine')).toBeVisible()
  await expect
    .poll(() => page.locator('.px-tela').evaluate((e) => getComputedStyle(e).opacity), { timeout: 3000 })
    .toBe('1')
  await page.keyboard.press('Escape')
  await expect(ficha).toHaveCount(0)
  await expect(page).toHaveURL(/\/livros$/)
  await expect(busca).toHaveValue('alice')
  /* O endereço da ficha abre a ficha, com o livro em vista. */
  await page.goBack()
  await expect(ficha).toBeVisible()
  await ficha.getByRole('button', { name: 'Voltar ao catálogo' }).click()
  await expect(ficha).toHaveCount(0)
})

test('o "Continuar" do Início é o que há de mais recente, e abre direto nele', async ({ page }) => {
  await page.addInitScript(() => {
    const agora = Date.now()
    localStorage.setItem(
      'frasy.livros.meus.v1',
      JSON.stringify([
        {
          id: 'meu-teste',
          titulo: 'Contos do rio',
          origem: 'arquivo',
          formato: 'epub',
          idioma: 'en',
          adicionadoEm: agora,
          abertoEm: agora + 60_000,
          status: 'lendo',
          etiquetas: [],
        },
      ]),
    )
  })
  await page.goto('/')
  const continuar = page.getByTestId('continuar-de-onde-parou')
  await expect(continuar).toContainText('Contos do rio', { timeout: 60_000 })
  await fecharSobreposicoes(page)
  await continuar.click()
  await expect(page).toHaveURL(/\/livros\/meu-teste\/ler$/)
})

test('o perfil mora nos Ajustes, e a busca leva à linha certa', async ({ page }) => {
  await page.goto('/perfil')
  await expect(page).toHaveURL(/\/ajustes\/voce$/, { timeout: 60_000 })
  await fecharSobreposicoes(page)
  await expect(page.getByRole('heading', { name: 'Meta diária' })).toBeVisible()
  const busca = page.getByTestId('busca-nos-ajustes')
  await busca.fill('letra')
  await expect(page.getByRole('button', { name: /Tamanho do texto/ })).toBeVisible()
  await busca.press('Enter')
  await expect(page).toHaveURL(/\/ajustes\/aparencia$/)
  await expect(page.locator('[data-achado]')).toContainText('Tamanho do texto')
  await expect(page.locator('[data-achado]')).toBeInViewport()
})

test('sem nenhum estudo, o Progresso mostra os primeiros passos', async ({ page }) => {
  await page.route('**/api/exercises/results*', (r) => r.fulfill({ json: [] }))
  await page.route('**/api/metrics/profile*', async (r) => {
    const j = await (await r.fetch()).json()
    await r.fulfill({ json: { ...j, reviews: 0, drillItems: 0, deckSize: 6, sessions: 1 } })
  })
  await page.goto('/estatisticas')
  const passos = page.getByTestId('progresso-primeiros-passos')
  await expect(passos).toBeVisible({ timeout: 60_000 })
  await expect(passos.locator('li[data-feita]')).toHaveCount(2)
  await passos.getByRole('button', { name: 'Jogar agora' }).click()
  await expect(page).toHaveURL(/\/jogar/)
})
