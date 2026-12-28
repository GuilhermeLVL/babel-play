import { expect, type Page, test } from '@playwright/test'

import { comFlags } from './_interprete'

/** O GUIA DA TELA (openspec `caminhos-a-vista`): as partículas mostram onde tocar, uma vez, e saem no primeiro gesto. */
test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'a largura é a do próprio teste')
  await page.setViewportSize({ width: 1280, height: 720 })
  await comFlags(page, { visual_sinal: true, livro_em_historia: true })
})

const dica = (page: Page) => page.getByTestId('guia-da-tela')
const foto = async (page: Page, nome: string) => {
  if (!process.env.FOTOS_DOS_PAINEIS) return
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${process.env.FOTOS_DOS_PAINEIS}/${nome}.png` })
}

test('livros: a estante apresenta Ler, Ouvir e Ver a história, uma vez só', async ({ page }) => {
  test.slow()
  await page.goto('/livros')
  await expect(dica(page)).toHaveAttribute('data-alvo', 'livro-ler', { timeout: 60_000 })
  await expect(dica(page)).toHaveText('Leia e toque em qualquer palavra para entender')
  await foto(page, 'guia-ler')
  await expect(dica(page)).toHaveAttribute('data-alvo', 'livro-ouvir', { timeout: 10_000 })
  await foto(page, 'guia-ouvir')
  await expect(dica(page)).toHaveAttribute('data-alvo', 'livro-historia', { timeout: 10_000 })
  await foto(page, 'guia-historia')
  await expect(dica(page)).toBeHidden({ timeout: 10_000 })

  await page.reload()
  await expect(page.getByTestId('ler-da-vitrine')).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(4500)
  await expect(dica(page)).toBeHidden()
})

test('um toque dispensa a apresentação, e o interruptor da conta desliga o guia', async ({ page }) => {
  test.slow()
  await page.goto('/livros')
  await expect(dica(page)).toBeVisible({ timeout: 60_000 })
  await page.getByTestId('busca-de-livros').click()
  await expect(dica(page)).toBeHidden()

  await page.getByTestId('avatar-da-conta').click()
  await page.getByTestId('interruptor-dicas').click()
  await expect(page.getByTestId('interruptor-dicas')).toHaveAttribute('aria-checked', 'false')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('guia-da-tela')).toHaveCount(0)
})

test('tocar três vezes no vazio pede ajuda, e a tela aponta o próximo passo', async ({ page }) => {
  test.slow()
  await page.goto('/')
  await expect(page.getByTestId('inicio-do-sinal')).toBeVisible({ timeout: 60_000 })
  await expect(dica(page)).toBeAttached({ timeout: 30_000 }) // ele chega depois da primeira pintura
  const titulo = page.getByRole('heading', { level: 1 })
  for (let i = 0; i < 3; i++) await titulo.click()
  await expect(dica(page)).toHaveText('Comece por aqui')
  await foto(page, 'guia-inicio')
})
