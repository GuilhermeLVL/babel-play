import { expect, test } from '@playwright/test'

import { comFlags } from './_interprete'

/**
 * OS TEMAS DO SINAL: todos livres, cada um com o seu cenário, e o texto legível por cima dele.
 *
 * O contraste é medido no bitmap: o cenário é lido em quadros de 8 px (o que o olho junta atrás de uma letra) e as cores de
 * texto do tema têm de passar em 99% deles. É a regra escrita em `src/lib/sinal/cenario.ts`.
 */
/** Os que nasceram com a cena em grãos (`cena_viva`): atrás do texto deles não há nada, e aqui só o contraste conta. */
const SO_EM_FORMA = 'noite onda ninfeia klimt aguaviva saturno brasa chuva vitral borboleta'.split(' ')

test.skip(({ viewport }) => (viewport?.width ?? 0) < 1200, 'um tamanho basta: o cartão e o cenário são os mesmos')

test('todo tema se veste com um toque, e o texto passa em cima do cenário', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await comFlags(page, { visual_sinal: true })
  await page.goto('/estilo')
  const cartoes = page.locator('.st-temas button')
  await expect(cartoes).toHaveCount(34, { timeout: 60_000 })
  await expect(page.locator('.st-temas small')).toHaveCount(0)

  /* Os que mais custavam (Seeds, conquista e temporada): um toque e pronto, e a escolha fica. */
  for (const id of ['aurora', 'observatorio', 'premium']) {
    await page.locator(`.st-temas button[data-px-tema="${id}"]`).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', id)
    await expect(page.locator(`.st-temas button[data-px-tema="${id}"]`)).toHaveAttribute('aria-pressed', 'true')
  }
  await expect
    .poll(async () => JSON.parse((await (await page.request.get('/api/settings')).json()).ui).theme)
    .toBe('premium')

  const ruins: string[] = []
  for (const modo of ['Claro', 'Escuro']) {
    await page.locator('.st-gosto-painel').getByRole('button', { name: modo, exact: true }).click()
    for (const id of await cartoes.evaluateAll((l) => l.map((b) => (b as HTMLElement).dataset.pxTema!))) {
      /* Só a pintura: trocar pelo botão 48 vezes gastaria minutos no WebGL por software da CI. */
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), id)
      await page.waitForTimeout(250)
      const r = await page.evaluate(() => {
        const cv = document.querySelector<HTMLCanvasElement>('.sinal-cenario')!
        const px = document.createElement('canvas')
        const [w, h] = [Math.round(innerWidth / 8), Math.round(innerHeight / 8)]
        px.width = w
        px.height = h
        const x = px.getContext('2d', { willReadFrequently: true })!
        const s = getComputedStyle(document.body)
        const cor = (nome: string) => {
          x.globalAlpha = 1
          x.fillStyle = s.getPropertyValue(nome).trim()
          x.fillRect(0, 0, 1, 1)
          return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3)
        }
        const lum = (c: number[]) => {
          const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }
        const razao = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
        const textos = { tinta: lum(cor('--ink')), apagado: lum(cor('--ink-muted')) }
        x.fillStyle = s.getPropertyValue('--canvas').trim()
        x.fillRect(0, 0, w, h)
        x.imageSmoothingQuality = 'high'
        x.drawImage(cv, 0, 0, w, h)
        const d = x.getImageData(0, 0, w, h).data
        const fundo: number[] = []
        for (let i = 0; i < d.length; i += 4) fundo.push(lum([d[i], d[i + 1], d[i + 2]]))
        const pior = (t: number) => {
          const l = fundo.map((f) => razao(t, f)).sort((a, b) => a - b)
          return l[Math.floor(l.length * 0.01)]
        }
        return {
          tinta: pior(textos.tinta),
          apagado: pior(textos.apagado),
          vazio: new Set(fundo.map((f) => f.toFixed(3))).size < 2,
        }
      })
      if (r.vazio && !SO_EM_FORMA.includes(id)) ruins.push(`${id} ${modo}: sem cenário`)
      if (r.tinta < 5.5 || r.apagado < 4.5)
        ruins.push(`${id} ${modo}: tinta ${r.tinta.toFixed(2)}, apagado ${r.apagado.toFixed(2)}`)
    }
  }
  /* o banco é um só para a suíte: a próxima tela volta ao tema da casa */
  await page.locator('.st-temas button[data-px-tema="sinal"]').click()
  await page.waitForTimeout(800)
  expect(ruins).toEqual([])
})

/* O teste de cima pede movimento reduzido, e por isso não via: com o movimento normal, toda troca de tema deixava a tela parada
   por 4 s, até o limite da transição do navegador (28/12/2026). */
test('com o movimento normal, o tema novo entra na hora', async ({ page }) => {
  test.slow()
  await comFlags(page, { visual_sinal: true })
  await page.goto('/estilo')
  await expect(page.locator('.st-temas button')).toHaveCount(34, { timeout: 60_000 })
  for (const id of ['aurora', 'mochi']) {
    const ms = await page.evaluate(async (tema) => {
      const t0 = performance.now()
      document.querySelector<HTMLElement>(`.st-temas button[data-px-tema="${tema}"]`)!.click()
      while (document.documentElement.dataset.theme !== tema && performance.now() - t0 < 8000)
        await new Promise((r) => setTimeout(r, 10))
      return performance.now() - t0
    }, id)
    expect(ms, id).toBeLessThan(2500)
    await page.waitForTimeout(900)
  }
})
