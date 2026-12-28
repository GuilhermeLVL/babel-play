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

/** Toca no meio da primeira ocorrência da palavra no capítulo aberto (o capítulo é outro documento). */
async function tocarNaPalavra(page: Page, palavra: string) {
  const f = page.frames().find((x) => x.url().startsWith('blob:'))!
  const c = await f.evaluate((alvo) => {
    const andar = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = andar.nextNode(); n; n = andar.nextNode()) {
      const i = n.textContent!.indexOf(alvo)
      if (i < 0) continue
      const r = document.createRange()
      r.setStart(n, i)
      r.setEnd(n, i + alvo.length)
      const b = r.getBoundingClientRect()
      const q = window.frameElement!.getBoundingClientRect()
      return { x: q.left + b.left + b.width / 2, y: q.top + b.top + b.height / 2 }
    }
    return null
  }, palavra)
  await page.mouse.click(c!.x, c!.y)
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

  /* A palavra tocada no livro passa na frente do que a voz diz. */
  await tocarNaPalavra(page, 'Fox')
  await expect(page.getByTestId('folha-da-palavra')).toBeVisible()
  await expect(palco.getByTestId('palavra-do-palco')).toHaveText('fox')
  await expect(page.getByTestId('desenho-da-palavra')).toHaveCount(0)
  await foto(page, 'leitor-tocada')
  await page.getByTestId('folha-da-palavra').getByRole('button', { name: 'Fechar' }).click()

  await page.getByTestId('narrador-desenhos').click()
  await expect(palco).toHaveCount(0)
  await page.getByTestId('narrador-desenhos').click()
  await expect(palco).toBeVisible()
})

test('leitor sem narração: a palavra tocada vira o objeto dela dentro do cartão, e é opcional', async ({ page }) => {
  test.slow()
  await abrirFabulas(page)
  await tocarNaPalavra(page, 'Fox')
  await expect(page.getByTestId('desenho-da-palavra').locator('[data-cena-sinal]')).toHaveAttribute(
    'data-desenho',
    desenho,
  )
  /* O palco sobe para a frente do livro só enquanto o cartão está aberto, e não rouba o toque de ninguém. */
  const palco = page.locator('.sinal-palco')
  await expect(palco).toHaveCSS('z-index', '2')
  await expect(palco).toHaveCSS('pointer-events', 'none')
  await foto(page, 'leitor-cartao')
  await page.getByTestId('folha-da-palavra').getByRole('button', { name: 'Fechar' }).click()
  await expect(palco).toHaveCSS('z-index', '0')

  await page.getByRole('button', { name: 'Aparência' }).click()
  await page.getByLabel('Desenhar em partículas as palavras lidas e tocadas').uncheck()
  await page.getByRole('button', { name: 'Fechar o painel' }).click()
  await tocarNaPalavra(page, 'Fox')
  await expect(page.getByTestId('folha-da-palavra')).toBeVisible()
  await expect(page.getByTestId('desenho-da-palavra')).toHaveCount(0)
})

test('modo limpo: os botões somem, voltam só perto das bordas, e a escolha fica', async ({ page }) => {
  test.slow()
  await abrirFabulas(page)
  const leitor = page.locator('.leitor')
  await page.getByTestId('leitor-ouvir').click()
  await foto(page, 'leitor-barra')
  await page.getByTestId('leitor-modo-limpo').click()
  await page.mouse.move(500, 360)
  await expect(leitor).toHaveAttribute('data-barras', 'ocultas', { timeout: 8000 })
  await expect(page.locator('.leitor-topo')).toHaveCSS('opacity', '0')
  await expect(page.locator('.leitor-base')).toHaveCSS('opacity', '0')
  await expect(page.getByTestId('palco-do-audiolivro')).toBeVisible()
  await foto(page, 'leitor-limpo')
  /* Mexer sobre o texto não traz nada; perto do alto, traz. */
  await page.mouse.move(420, 300, { steps: 6 })
  await page.waitForTimeout(300)
  await expect(leitor).toHaveAttribute('data-barras', 'ocultas')
  await page.mouse.move(420, 40, { steps: 6 })
  await expect(leitor).not.toHaveAttribute('data-barras', 'ocultas')
  await foto(page, 'leitor-limpo-com-barras')

  await page.reload()
  await expect(page.locator('[data-testid=leitor][data-estado=pronto]')).toBeVisible({ timeout: 30_000 })
  await expect(leitor).toHaveAttribute('data-limpo', '')
  await page.mouse.move(420, 20, { steps: 3 })
  await page.getByTestId('leitor-modo-limpo').click()
  await expect(leitor).not.toHaveAttribute('data-imersivo', '')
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
