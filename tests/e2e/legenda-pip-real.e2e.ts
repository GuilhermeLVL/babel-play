import { expect, type Page, test } from '@playwright/test'

import { iniciarCaptura } from './_captura'
import { abrirTela, clicarRobusto } from './_helpers'

test.use({
  ...(process.env.CANAL ? { channel: process.env.CANAL, headless: false } : {}),
  serviceWorkers: process.env.SEM_SW ? 'block' : 'allow',
  permissions: ['microphone'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--auto-select-desktop-capture-source=Entire screen',
    ],
  },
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

test('exploração: PiP real', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280')
  test.setTimeout(120_000)
  if (process.env.SEM_ROTA)
    await page.addInitScript(() => {
      const orig = window.fetch.bind(window)
      window.fetch = async (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
        const r = await orig(input, init)
        if (!url.includes('/api/flags')) return r
        const corpo = (await r
          .clone()
          .json()
          .catch(() => ({ flags: {} }))) as { flags?: Record<string, unknown> }
        return new Response(
          JSON.stringify({ ...corpo, flags: { ...corpo.flags, legenda_flutuante_v2: { ligada: true } } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
    })
  if (!process.env.SEM_ROTA) {
    await page.route(/huggingface\.co|hf\.co|cdn-lfs/, (r) => r.abort())
    await comAV2(page)
  }
  await abrirTela(page, '/capturar')
  if (process.env.COM_SW) {
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('/sw.js', { scope: '/' })
      await navigator.serviceWorker.ready
    })
    await page.waitForTimeout(3000)
    await abrirTela(page, '/capturar')
    console.log('controlada pelo SW:', await page.evaluate(() => !!navigator.serviceWorker.controller))
  }
  await iniciarCaptura(page)
  await clicarRobusto(
    page,
    page.getByRole('toolbar', { name: 'Controles da captura' }).getByRole('button', { name: 'Legendas flutuantes' }),
  )
  await page.waitForTimeout(2500)
  console.log(
    'paginas',
    page
      .context()
      .pages()
      .map((p) => p.url()),
  )
  for (const [i, p] of page.context().pages().entries())
    await p
      .screenshot({
        path: `/private/tmp/claude-501/-Users-guilhermepinheirodeoliveira-orca-workspaces-babel-play-hippocamp/cf55e47e-21a9-4c5c-976b-936e26614b47/scratchpad/pipexp/pag${i}.png`,
      })
      .catch((e) => console.log('shot', i, String(e).slice(0, 80)))
  const r = await page.evaluate(() => {
    const w = (window as unknown as { documentPictureInPicture: { window: Window | null } }).documentPictureInPicture
      .window
    if (!w) return 'sem janela'
    const d = w.document
    const raiz = d.querySelector('.le-raiz') ?? d.body.firstElementChild?.firstElementChild ?? d.body
    return {
      sheets: d.styleSheets.length,
      mainSheets: document.styleSheets.length,
      heads: [...d.head.children]
        .map((n) => n.tagName + ' ' + (n.getAttribute('href') ?? n.getAttribute('data-vite-dev-id') ?? ''))
        .slice(0, 40),
      mainHeads: [...document.head.children]
        .map((n) => n.tagName + ' ' + (n.getAttribute('href') ?? n.getAttribute('data-vite-dev-id') ?? ''))
        .slice(0, 60),
      ff: raiz ? w.getComputedStyle(raiz).fontFamily : 'sem raiz',
      bg: w.getComputedStyle(d.body).backgroundColor,
    }
  })
  console.log(JSON.stringify(typeof r === 'string' ? r : { sheets: r.sheets, ff: r.ff }, null, 1))
  const variantes = await page.evaluate(async () => {
    const w = (window as unknown as { documentPictureInPicture: { window: Window } }).documentPictureInPicture.window
    const d = w.document
    const href = document.querySelector<HTMLLinkElement>('link[href*="index-"][rel=stylesheet]')!.href
    const tenta = (cfg: (l: HTMLLinkElement) => void) =>
      new Promise<string>((ok) => {
        const l = d.createElement('link')
        l.rel = 'stylesheet'
        cfg(l)
        l.onload = () => ok('load ' + !!l.sheet)
        l.onerror = () => ok('error')
        d.head.appendChild(l)
        setTimeout(() => ok('timeout'), 4000)
      })
    const copia = d.querySelector('link')!
    return {
      sw: !!navigator.serviceWorker?.controller,
      coi: (window as unknown as { crossOriginIsolated: boolean }).crossOriginIsolated,
      base: d.baseURI,
      url: d.URL,
      attrs: [...copia.attributes].map((a) => a.name + '=' + a.value),
      semCors: await tenta((l) => (l.href = href)),
      comCors: await tenta((l) => {
        l.crossOrigin = ''
        l.href = href
      }),
      relativoComCors: await tenta((l) => {
        l.setAttribute('crossorigin', '')
        l.setAttribute('href', '/assets/' + href.split('/assets/')[1])
      }),
      fetch: await Promise.race([
        w.fetch(href).then(
          (r) => r.status + ' ' + r.type,
          (e) => 'erro ' + e,
        ),
        new Promise((ok) => setTimeout(() => ok('fetch timeout'), 4000)),
      ]),
      fetchMain: await fetch(href).then(
        (r) => r.status + ' ' + r.type,
        (e) => 'erro ' + e,
      ),
    }
  })
  console.log(JSON.stringify(variantes, null, 1))
  expect(r).not.toBe('sem janela')
})
