import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect, type Page, test } from '@playwright/test'

import { empacotarHome } from '../../scripts/site/empacotar'
import { gerarSite, opcoesDoAmbiente } from '../../scripts/site/gerar'

/**
 * A HOME DO SITE PÚBLICO NO NAVEGADOR (`scripts/site/home.ts` + `src/site/inicio.js`): o texto cabe na tela, nada estica sem
 * desenho, e o que é de tocar funciona. O desenho em si não é conferido: o Chromium dos testes pode não ter WebGL 2, e a
 * página tem de servir com ele ou sem ele.
 *
 * A página vem do próprio gerador e é servida por `page.route` numa origem de mentira, com `public/` e as fontes do disco:
 * não depende do build nem do servidor de dev.
 */
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const ORIGEM = 'http://site-publico.teste'
const PAGINAS = gerarSite(
  opcoesDoAmbiente({ VITE_PUBLIC_URL: 'https://frasy.com.br' }, path.join(RAIZ, 'content', 'guias'), '5.3.0', '5.3.0')
    .opcoes,
)
const FONTES: Record<string, string> = {
  archivo: '@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2',
  'geist-mono': '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2',
  geist: '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2',
  newsreader: '@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2',
  silkscreen: '@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff2',
}
const TIPOS: Record<string, string> = { '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png' }

let script = ''
test.beforeAll(async () => {
  script = (await empacotarHome(RAIZ)).codigo
})

async function abrirHome(page: Page, { semWebgl = false } = {}) {
  if (semWebgl)
    await page.addInitScript(() => {
      const antes = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, ...resto: unknown[]) {
        return tipo.startsWith('webgl') ? null : (antes as (...a: unknown[]) => unknown).call(this, tipo, ...resto)
      } as typeof antes
    })
  await page.route(`${ORIGEM}/**`, async (rota) => {
    const caminho = new URL(rota.request().url()).pathname
    if (caminho === '/')
      return rota.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGINAS.get('inicio.html') })
    if (caminho === '/site/inicio.js') return rota.fulfill({ contentType: 'text/javascript', body: script })
    const fonte = Object.entries(FONTES).find(([nome]) => caminho.startsWith(`/fontes/${nome}`))
    const arquivo = fonte ? path.join(RAIZ, 'node_modules', fonte[1]) : path.join(RAIZ, 'public', caminho)
    try {
      return await rota.fulfill({
        body: readFileSync(arquivo),
        contentType: fonte ? 'font/woff2' : (TIPOS[path.extname(arquivo)] ?? 'application/octet-stream'),
      })
    } catch {
      return rota.fulfill({ status: 404, body: '' })
    }
  })
  await page.goto(`${ORIGEM}/`)
}

test('sem WebGL 2: texto corrido, sem buraco para rolar e sem controle que não faz nada', async ({ page }) => {
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))
  await abrirHome(page, { semWebgl: true })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Todo som tem uma frase dentro.')
  await page.waitForTimeout(3000)
  await expect(page.locator('html')).not.toHaveClass(/vivo/)
  for (const s of await page.locator('main > section:not(#tudo)').all())
    expect((await s.boundingBox())!.height).toBeLessThan(page.viewportSize()!.height)
  await expect(page.locator('#diga')).toBeHidden()
  await expect(page.locator('#trilho')).toBeHidden()
  await expect(page.locator('#cor')).toBeHidden()
  expect(erros).toEqual([])
})

test('nada passa da largura da tela, e o convite aparece sem rolar', async ({ page }) => {
  await abrirHome(page)
  const largura = page.viewportSize()!.width
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura)
  const convite = page.locator('#ini').getByRole('link', { name: 'Abrir o Frasy · grátis' })
  await expect(convite).toBeInViewport({ ratio: 1 })
  await expect(convite).toHaveAttribute('href', '/app')
  for (const nome of ['Entrar', 'Criar conta'])
    await expect(page.locator('.topo').getByRole('link', { name: nome })).toBeInViewport({ ratio: 1 })
})

for (const [largura, altura] of [
  [1366, 768],
  [1536, 730],
  [1280, 720],
  [1920, 1080],
])
  test(`${largura}×${altura}: o texto do topo cabe entre o cabeçalho e o pé`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1280', 'telas de computador')
    await page.setViewportSize({ width: largura, height: altura })
    await abrirHome(page)
    const titulo = (await page.getByRole('heading', { level: 1 }).boundingBox())!
    const topo = (await page.locator('.topo').boundingBox())!
    expect(titulo.y).toBeGreaterThanOrEqual(topo.y + topo.height)
    await expect(page.locator('#ini').getByRole('link')).toBeInViewport({ ratio: 1 })
  })

test('com o desenho de pé: claro e escuro trocam, e a barra leva pela página', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'o mesmo nas três telas')
  test.slow()
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await abrirHome(page)
  const dePe = await page
    .waitForFunction(() => document.documentElement.dataset.palco === 'de-pe', null, { timeout: 45_000 })
    .then(() => true)
    .catch(() => false)
  test.skip(!dePe, 'este Chromium não tem WebGL 2')
  const papel = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--papel'))
  expect(await papel()).toBe('#f1efe9')
  await page.getByRole('button', { name: 'Trocar entre claro e escuro' }).click()
  expect(await papel()).toBe('#0c0c0b')
  await page.getByRole('slider', { name: 'Posição na página' }).fill('500')
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(2000)
})
