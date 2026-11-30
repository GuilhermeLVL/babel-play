import path from 'node:path'

import { expect, type Frame, type Page, test } from '@playwright/test'

import { fecharSobreposicoes } from './_helpers'

/**
 * O POP-UP DA SELEÇÃO DO LEITOR: as ações do trecho (grifar, nota, traduzir, explicar…) flutuam SOBREPOSTAS junto da
 * seleção, sem cobri-la e SEM mexer o texto (nada de barra no pé encolhendo a área do livro e repaginando). Não existe mais
 * barra inferior de seleção. Chromium (desktop e celular) e WebKit (`playwright.webkit.config.ts`).
 */
const FIXTURE = path.resolve('tests', 'fixtures', 'livros', 'fabulas-cc0.epub')

/** O documento do capítulo (no WebKit ele é recriado depois de grifar: sempre buscar de novo). */
async function quadroDoLivro(page: Page): Promise<Frame> {
  let achado: Frame | undefined
  await expect(async () => {
    for (const f of page.frames())
      if (
        f.url().startsWith('blob:') &&
        (await f
          .getByText('orchard', { exact: false })
          .count()
          .catch(() => 0))
      )
        achado = f
    if (!achado) throw new Error('o capítulo ainda não abriu')
  }).toPass({ timeout: 15_000 })
  return achado!
}

async function abrirLivro(page: Page): Promise<Frame> {
  await page.goto('/leitor')
  await expect(page.getByTestId('estante')).toBeVisible({ timeout: 30_000 })
  await page.getByTestId('abrir-arquivo').setInputFiles(FIXTURE)
  await expect(page.locator('[data-testid=leitor][data-estado=pronto]')).toBeVisible({ timeout: 30_000 })
  await fecharSobreposicoes(page)
  return quadroDoLivro(page)
}

/** Seleciona o parágrafo que contém `texto` (como o arrastar do dedo) e devolve o retângulo da seleção na janela do app. */
async function selecionar(page: Page, _f: Frame, texto: string) {
  const f = await quadroDoLivro(page)
  await f.evaluate((t) => {
    const p = [...document.querySelectorAll('p')].find((x) => x.textContent?.includes(t))
    if (!p) throw new Error(`sem parágrafo com "${t}"`)
    const r = document.createRange()
    r.selectNodeContents(p)
    const s = getSelection()!
    s.removeAllRanges()
    s.addRange(r)
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
  }, texto)
  await expect(page.getByTestId('barra-da-selecao')).toBeVisible({ timeout: 5000 })
}

/** Os retângulos (linhas) da seleção, na janela do app. */
const retsDaSelecao = (page: Page, f: Frame) =>
  f.evaluate(() => {
    const r = getSelection()!.getRangeAt(0)
    const q = window.frameElement!.getBoundingClientRect()
    return [...r.getClientRects()]
      .filter((c) => c.width > 0 && c.height > 0)
      .map((c) => ({ x: c.left + q.left, y: c.top + q.top, w: c.width, h: c.height }))
  })

/** A posição de cada bloco de texto do capítulo (se o livro repaginar ou pular, muda). */
const posicoesDoTexto = (f: Frame) =>
  f.evaluate(() =>
    [...document.querySelectorAll('p, h1, h2, h3')].map((e) => {
      const c = e.getBoundingClientRect()
      return [Math.round(c.left * 100) / 100, Math.round(c.top * 100) / 100, Math.round(c.height * 100) / 100]
    }),
  )

test.describe('Leitor: pop-up da seleção', () => {
  test('aparece junto da seleção sem cobri-la nem mexer o texto; sem barra no pé; Esc fecha', async ({ page }) => {
    const f = await abrirLivro(page)
    const antes = await posicoesDoTexto(f)
    const alturaDoMotor = await page.locator('.leitor-motor').evaluate((e) => e.getBoundingClientRect().height)

    await selecionar(page, f, 'hungry fox')
    const popup = page.getByTestId('barra-da-selecao')
    await page.waitForTimeout(400)
    if (process.env.CAPTURAS_DO_POPUP)
      await page.screenshot({ path: `${process.env.CAPTURAS_DO_POPUP}/popup-${test.info().project.name}.png` })

    // Sobreposto: fixo, mais estreito que a tela e fora do fluxo (a área do livro não mudou de tamanho).
    expect(await popup.evaluate((e) => getComputedStyle(e).position)).toBe('fixed')
    await expect(popup).toHaveAttribute('data-lado', /acima|abaixo|direita|esquerda/)
    expect(await page.locator('.leitor-motor').evaluate((e) => e.getBoundingClientRect().height)).toBeCloseTo(
      alturaDoMotor,
      0,
    )

    // Não cobre nenhuma linha da seleção.
    const caixa = (await popup.boundingBox())!
    for (const r of await retsDaSelecao(page, f)) {
      const sobrepoe =
        caixa.x < r.x + r.w && r.x < caixa.x + caixa.width && caixa.y < r.y + r.h && r.y < caixa.y + caixa.height
      expect(sobrepoe, `pop-up ${JSON.stringify(caixa)} cobre a linha ${JSON.stringify(r)}`).toBe(false)
    }
    // Dentro da janela.
    const vp = page.viewportSize()!
    expect(caixa.x).toBeGreaterThanOrEqual(0)
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(vp.width)
    expect(caixa.y).toBeGreaterThanOrEqual(0)

    // O texto não se mexeu um pixel.
    expect(await posicoesDoTexto(f)).toEqual(antes)

    // Esc fecha, e o texto continua parado.
    await page.keyboard.press('Escape')
    await expect(popup).toBeHidden()
    expect(await posicoesDoTexto(f)).toEqual(antes)
  })

  test('as ações do pop-up funcionam: grifar, nota, traduzir e explicar', async ({ page }) => {
    /* Parágrafos do fim da fábula: o grifo e a nota ficam guardados na conta e não podem cair nos trechos que as outras suítes usam. */
    const f = await abrirLivro(page)
    const popup = page.getByTestId('barra-da-selecao')

    await selecionar(page, f, 'He missed again')
    await popup.getByRole('button', { name: 'Grifar em amarelo' }).click()
    await expect(popup).toBeHidden()

    await selecionar(page, f, 'He tried many times')
    await popup.getByRole('button', { name: 'Nota' }).click()
    await popup.getByLabel('Sua nota sobre o trecho').fill('uma nota')
    await popup.getByRole('button', { name: 'Salvar nota' }).click()
    await expect(page.getByRole('button', { name: /Anotações\s*\d/ })).toBeVisible({ timeout: 15_000 })

    await selecionar(page, f, 'hungry fox')
    await popup.getByRole('button', { name: 'Traduzir' }).click()
    await expect(popup.getByRole('status').first()).toBeVisible()
    await popup.getByRole('button', { name: 'Voltar' }).click()

    await popup.getByTestId('selecao-explicar').click()
    // Disponível: abre a explicação no pop-up; indisponível: o botão fica e diz o porquê. Em ambos o texto não some.
    await expect(popup).toBeVisible()
  })

  test('abrir o pop-up repetidamente não mexe o texto', async ({ page }) => {
    const f = await abrirLivro(page)
    const antes = await posicoesDoTexto(f)
    for (const trecho of ['hungry fox', 'but he did not reach', 'orchard']) {
      await selecionar(page, f, trecho)
      await page.waitForTimeout(250)
      expect(await posicoesDoTexto(f)).toEqual(antes)
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('barra-da-selecao')).toBeHidden()
    }
    expect(await posicoesDoTexto(f)).toEqual(antes)
  })
})
