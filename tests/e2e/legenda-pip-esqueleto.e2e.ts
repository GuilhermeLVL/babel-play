import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { abrirTela, clicarRobusto } from './_helpers'

/**
 * A DOCUMENT PiP DE VERDADE CONTRA O HTML DE PRODUÇÃO (auditoria `docs/auditorias/legenda-pip-2026-12-16.md`).
 *
 * Em produção o esqueleto do Início (`scripts/vite/esqueletoDoInicio.ts`, `comEsqueleto`) põe a folha PRINCIPAL do app
 * (`index-*.css`: tokens, Tailwind, `@font-face` da Inter) no `<body>`, depois do `#root`. A cópia das folhas para a janela
 * lia só o `<head>`: a janela saía em "Times", fundo branco e 30 px de altura (a legenda achava que era uma faixa). O
 * `legenda-pip-real.e2e.ts` não pegava isso: o build local e o `dev:local` não ligam o esqueleto.
 *
 * PRECISA DO BUILD COM O ESQUELETO (sem ele o teste se pula, dizendo por quê):
 *
 *     VITE_AUTH_REQUIRED=1 VITE_SUPABASE_URL=https://supabase-falso.invalid VITE_SUPABASE_ANON_KEY=chave-falsa npx vite build
 *     SECRET_KEY=<32+ chars> TRUST_PROXY=false SELF_HOST=1 NODE_ENV=production AUTH_REQUIRED=0 \
 *       DATABASE_URL=pglite:/tmp/pip-e2e PORT=3177 node node_modules/tsx/dist/cli.mjs server.ts
 *     BASE_URL=http://localhost:3177 npx playwright test tests/e2e/legenda-pip-esqueleto.e2e.ts --project=desktop-1280
 *
 * Roda com a janela à vista (Chromium com interface), como a PiP do dono; `PIP_SEM_JANELA=1` (ou a CI) roda sem.
 * Com `PIP_ESQUELETO_SHOTS=<pasta>`, fotografa a janela.
 */
test.use({
  headless: !!process.env.CI || !!process.env.PIP_SEM_JANELA,
  permissions: ['microphone'],
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
})

async function comAV2(page: Page) {
  await page.route('**/api/flags', async (r) => {
    const resp = await r.fetch()
    const corpo = (await resp.json().catch(() => ({ flags: {} }))) as { flags?: Record<string, unknown> }
    await r.fulfill({
      response: resp,
      json: { ...corpo, flags: { ...corpo.flags, legenda_flutuante_v2: { ligada: true } } },
    })
  })
}

/** O HTML servido tem a folha principal DEPOIS do `#root` (o esqueleto ligado, como em produção)? */
async function htmlComEsqueleto(page: Page): Promise<boolean> {
  const html = await (await page.request.get('/')).text()
  const root = html.indexOf('<div id="root"></div>')
  const folha = html.search(/<link rel="stylesheet"[^>]*\/assets\/index-[^"]+\.css/)
  return root >= 0 && folha > root
}

/** O que a janela mostra: fonte, fundo e alturas (do contêiner e da legenda) contra a altura da janela. */
const medir = (pip: Page) =>
  pip.evaluate(() => {
    const raiz = document.querySelector<HTMLElement>('.le-raiz')
    const conteiner = document.body.firstElementChild as HTMLElement | null
    const cs = raiz ? getComputedStyle(raiz) : null
    const fundoDoConteiner = conteiner ? getComputedStyle(conteiner).backgroundColor : ''
    return {
      fonte: cs?.fontFamily ?? '',
      fundo: cs?.backgroundColor ?? '',
      fundoDoConteiner,
      canvas: getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim(),
      alturaDaJanela: innerHeight,
      alturaDoConteiner: conteiner?.getBoundingClientRect().height ?? 0,
      alturaDaLegenda: raiz?.getBoundingClientRect().height ?? 0,
      modo: raiz?.dataset.modo,
      lang: document.documentElement.getAttribute('lang'),
      titulo: document.title,
    }
  })

test('Document PiP real com o HTML de produção: a folha do <body> chega, com fonte, fundo e altura', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'a Document PiP é do computador')
  test.skip(
    !(await htmlComEsqueleto(page)),
    'precisa do build com o esqueleto (o index-*.css no <body>): ver o comentário do arquivo',
  )
  test.slow()
  await page.route(/huggingface\.co|hf\.co|cdn-lfs/, (r) => r.abort())
  await comAV2(page)
  await page.addInitScript(() => localStorage.removeItem('babel.legendasFlutuantes.tamanhos'))
  await abrirTela(page, '/capturar')
  expect(await page.evaluate(() => 'documentPictureInPicture' in window), 'Chromium com Document PiP').toBe(true)
  /* A pré-condição, na página viva: a folha principal é filha do <body>, como em frasy.com.br. */
  expect(
    await page.evaluate(() => !!document.querySelector('body > link[rel~="stylesheet"][href*="/assets/index-"]')),
    'index-*.css no <body>',
  ).toBe(true)

  const abriu = page.context().waitForEvent('page')
  await clicarRobusto(page, page.locator('button[data-px="flutuante"]').first())
  const pip = await abriu
  await expect(pip.locator('.le-raiz')).toBeVisible()
  /* Medida num tamanho de janela conhecido (o Playwright aplica o viewport do contexto à página da PiP). */
  await pip.setViewportSize({ width: 480, height: 270 })
  await expect.poll(async () => (await medir(pip)).alturaDaLegenda).toBeGreaterThan(200)

  const m = await medir(pip)
  if (process.env.PIP_ESQUELETO_SHOTS) {
    mkdirSync(process.env.PIP_ESQUELETO_SHOTS, { recursive: true })
    await pip.screenshot({ path: join(process.env.PIP_ESQUELETO_SHOTS, 'pip-esqueleto-480x270.png') })
  }
  /* A fonte do app, nunca a "Times" do navegador. */
  expect(m.fonte).toMatch(/Inter/)
  expect(m.fonte).not.toMatch(/Times/)
  /* Os tokens chegaram (a folha do <body>) e o fundo é o do tema, não transparente nem branco. */
  expect(m.canvas).not.toBe('')
  expect(m.fundo).not.toBe('rgba(0, 0, 0, 0)')
  expect(m.fundoDoConteiner).not.toMatch(/^rgba?\(255, 255, 255/)
  /* O contêiner e a legenda ocupam a janela inteira: não desabam para a "faixa" de 30 px. */
  expect(Math.abs(m.alturaDoConteiner - m.alturaDaJanela)).toBeLessThanOrEqual(1)
  expect(Math.abs(m.alturaDaLegenda - m.alturaDaJanela)).toBeLessThanOrEqual(1)
  expect(m.modo).not.toBe('faixa')
  /* Idioma e título na janela. */
  expect(m.lang).toBeTruthy()
  expect(m.titulo).toContain('Frasy')

  /* 240×140: o "Fechar" fica dentro da janela (o estado encolhe com reticências). */
  await pip.setViewportSize({ width: 240, height: 140 })
  const fechar = pip.getByRole('button', { name: 'Fechar as legendas flutuantes' })
  await expect(fechar).toBeVisible()
  const r = await fechar.boundingBox()
  expect(r && r.x + r.width).toBeLessThanOrEqual(240.5)
})
