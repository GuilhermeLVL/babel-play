import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { iniciarCaptura } from './_captura'
import { abrirTela, clicarRobusto } from './_helpers'

/**
 * A LEGENDA V2 NA DOCUMENT PiP DE VERDADE (openspec `legenda-flutuante-v2`, flag `legenda_flutuante_v2` ligada pela resposta de
 * `GET /api/flags`). O Chromium do Playwright tem `documentPictureInPicture` (também sem janela); o pedido precisa de gesto, e
 * o clique no botão da captura é o gesto. A janela vira uma `Page` do contexto: dá para medir, redimensionar e fotografar.
 *
 * O QUE ISTO PROVA, que a PiP simulada por `<iframe>` (`legenda-flutuante-v2.e2e.ts`) não provava:
 *  - a janela TEM ESTILO (Inter, fundo do tema), mesmo com a interceptação de rede do Playwright ligada (`page.route`), que
 *    PRENDE os pedidos da janela: era exatamente a captura do dono no staging ("Times", fundo branco) quando o CSS ia como
 *    `<link>` e a janela tinha de baixá-lo. Agora as regras vão como texto (`prepararJanela`). Contra o build de produção
 *    (`BASE_URL` de um `npm run build` servido), é a regressão exata; no dev o CSS já é `<style>`;
 *  - os MODOS pelo formato: faixa (1200×90 e 800×60), compacto (320×180), médio (480×270), completo (640×360) e alto (360×640),
 *    sem controle fora da janela, sem dois controles um por cima do outro e sem rolagem de lado;
 *  - o HISTÓRICO (H) abre por cima, com a busca; o TEMA da janela vale à parte do app.
 *
 * Com `LEG_PREMIUM_SHOTS=<pasta>`, fotografa cada modo no claro e no escuro, e o histórico.
 */
test.use({
  permissions: ['microphone'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--auto-select-desktop-capture-source=Entire screen',
    ],
  },
})

const FRASES: Array<[string, string]> = [
  ['Did you see the final round last night?', 'Você viu a rodada final ontem à noite?'],
  ['Yeah, the last goal was absolutely unbelievable.', 'Sim, o último gol foi inacreditável.'],
  ['We should watch the next match together.', 'A gente devia assistir ao próximo jogo junto.'],
  ['Bring snacks, I will take care of the drinks.', 'Traga petiscos, eu cuido das bebidas.'],
]

const PASTA = process.env.LEG_PREMIUM_SHOTS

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

/** As medidas que provam "nada cortado nem sobreposto": controles à vista dentro da janela, sem cruzar, sem rolar de lado. */
const medidas = (pip: Page) =>
  pip.evaluate(() => {
    const raiz = document.querySelector<HTMLElement>('.le-raiz')!
    const cs = getComputedStyle(raiz)
    const visiveis = [
      ...document.querySelectorAll<HTMLElement>('.le-topo button, .le-pilula[data-visivel] button'),
    ].filter((b) => b.offsetParent !== null && b.getBoundingClientRect().width > 0)
    const rects = visiveis.map((b) => b.getBoundingClientRect())
    const fora = visiveis.filter((_, i) => {
      const r = rects[i]
      return r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5
    })
    let cruzam = 0
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]
        const b = rects[j]
        if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5)
          cruzam++
      }
    return {
      modo: raiz.dataset.modo,
      fonte: cs.fontFamily,
      fundo: cs.backgroundColor,
      fora: fora.map((b) => b.getAttribute('aria-label')),
      cruzam,
      deLado: document.documentElement.scrollWidth > innerWidth + 1 || raiz.scrollWidth > raiz.clientWidth + 1,
      topo: !!document.querySelector('.le-topo'),
      coluna: !!document.querySelector('.le-palavras:not([hidden])'),
    }
  })

async function foto(pip: Page, nome: string) {
  if (!PASTA) return
  mkdirSync(PASTA, { recursive: true })
  await pip.waitForTimeout(300)
  await pip.screenshot({ path: join(PASTA, `${nome}.png`) })
}

test('Document PiP de verdade: com estilo, modos pelo formato, histórico e tema', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'a Document PiP é do computador')
  test.slow()
  await page.route(/huggingface\.co|hf\.co|cdn-lfs/, (r) => r.abort())
  await comAV2(page)
  await page.addInitScript(() => {
    if (sessionStorage.getItem('premium-limpo')) return
    sessionStorage.setItem('premium-limpo', '1')
    for (const k of ['babel.legendasFlutuantes.tamanhos', 'frasy.legendaFlutuanteV2', 'theme'])
      localStorage.removeItem(k)
  })
  await abrirTela(page, '/capturar')
  expect(await page.evaluate(() => 'documentPictureInPicture' in window), 'Chromium com Document PiP').toBe(true)
  await iniciarCaptura(page)
  await page.evaluate(
    (ps) =>
      (window as unknown as { __simFalas: (t: string[], f?: string, l?: string, tr?: string[]) => number }).__simFalas(
        ps.map((p) => p[0]),
        undefined,
        'en',
        ps.map((p) => p[1]),
      ),
    FRASES,
  )

  const abriu = page.context().waitForEvent('page')
  await clicarRobusto(
    page,
    page.getByRole('toolbar', { name: 'Controles da captura' }).getByRole('button', { name: 'Legendas flutuantes' }),
  )
  const pip = await abriu
  await expect(pip.locator('.le-raiz')).toBeVisible()
  await expect(pip.locator('.le-item').last()).toContainText('drinks', { timeout: 20_000 })

  /* COM ESTILO: a fonte do app e o fundo do tema, não o "Times" e o branco da captura do dono. */
  const m0 = await medidas(pip)
  expect(m0.fonte).toMatch(/Inter/)
  expect(m0.fundo).not.toBe('rgba(0, 0, 0, 0)')

  const MODOS = [
    ['faixa', 1200, 90],
    ['faixa-baixa', 800, 60],
    ['compacto', 320, 180],
    ['medio', 480, 270],
    ['completo', 640, 360],
    ['alto', 360, 640],
  ] as const
  for (const escuro of [false, true]) {
    await page.evaluate((e) => document.documentElement.classList.toggle('dark', e), escuro)
    for (const [nome, l, a] of MODOS) {
      await pip.setViewportSize({ width: l, height: a })
      const modo = nome === 'faixa-baixa' ? 'faixa' : nome
      await expect(pip.locator('.le-raiz')).toHaveAttribute('data-modo', modo)
      if (modo === 'faixa') {
        /* A pílula aparece ao passar o mouse; nada dela sai da janela nem cruza outro controle. */
        await pip.mouse.move(l / 2, a / 2)
        await pip.mouse.move(l / 2 + 5, a / 2)
        await expect(pip.locator('.le-pilula')).toHaveAttribute('data-visivel', '')
      }
      const m = await medidas(pip)
      expect(m.fora, `${nome}: nenhum controle fora da janela`).toEqual([])
      expect(m.cruzam, `${nome}: nenhum controle por cima de outro`).toBe(0)
      expect(m.deLado, `${nome}: sem rolagem de lado`).toBe(false)
      if (modo === 'faixa') {
        expect(m.topo, 'faixa sem topo').toBe(false)
        expect(m.coluna, 'faixa sem coluna').toBe(false)
        await expect(pip.locator('.le-faixa-falas')).toContainText('bebidas')
      }
      if (modo === 'completo') expect(m.coluna).toBe(true)
      await foto(pip, `${nome}-${escuro ? 'escuro' : 'claro'}`)
      /* Sai de cima: a pílula some e a faixa volta a trocar as falas. */
      if (modo === 'faixa') await page.mouse.move(5, 5)
    }
  }

  /* O HISTÓRICO, por cima da legenda (que segue ao vivo), com a busca. */
  await pip.setViewportSize({ width: 480, height: 360 })
  await pip.locator('.le-raiz').focus()
  await pip.keyboard.press('h')
  const historico = pip.getByRole('dialog', { name: 'Histórico desta sessão' })
  await expect(historico).toBeVisible()
  await expect(historico.getByRole('listitem')).toHaveCount(FRASES.length)
  await foto(pip, 'historico-escuro')
  /* Com o histórico aberto, em todo formato: nenhum controle (copiar, fechar, copiar tudo, busca) por cima de outro nem da caixa de busca. */
  for (const [nome, l, a] of MODOS) {
    await pip.setViewportSize({ width: l, height: a })
    await expect(historico, `${nome}: histórico aberto`).toBeVisible()
    const h = await pip.evaluate(() => {
      const caixa = document.querySelector<HTMLElement>('.le-hist-busca input')!.getBoundingClientRect()
      const lista = document.querySelector<HTMLElement>('.le-hist-lista')!
      lista.scrollTop = 0
      const botoes = [...document.querySelectorAll<HTMLElement>('.le-historico button')].filter(
        (b) => b.offsetParent !== null && b.getBoundingClientRect().width > 0,
      )
      const rects = botoes.map((b) => b.getBoundingClientRect())
      const inter = (x: DOMRect, y: DOMRect) =>
        x.left < y.right - 0.5 && y.left < x.right - 0.5 && x.top < y.bottom - 0.5 && y.top < x.bottom - 0.5
      let entreSi = 0
      for (let i = 0; i < rects.length; i++)
        for (let j = i + 1; j < rects.length; j++) if (inter(rects[i], rects[j])) entreSi++
      const notaCaixa = rects.filter((r) => inter(r, caixa)).length
      const primeiro = document.querySelector<HTMLElement>('.le-hist-item .le-ic')
      const folga = primeiro ? primeiro.getBoundingClientRect().top - caixa.bottom : 99
      return { entreSi, notaCaixa, folga }
    })
    expect(h.entreSi, `${nome}: histórico sem controle por cima de outro`).toBe(0)
    expect(h.notaCaixa, `${nome}: nenhum controle sobre a caixa de busca`).toBe(0)
    expect(h.folga, `${nome}: o copiar da primeira fala não encosta na busca`).toBeGreaterThanOrEqual(4)
  }
  await pip.setViewportSize({ width: 480, height: 360 })
  await historico.getByRole('searchbox').fill('jogo')
  await expect(historico.getByRole('listitem')).toHaveCount(1)
  await foto(pip, 'historico-busca-escuro')
  await pip.keyboard.press('Escape')
  await pip.keyboard.press('Escape')
  await expect(historico).toHaveCount(0)

  /* O TEMA da janela, à parte do app: claro fixo com o app no escuro. */
  await pip.getByRole('button', { name: 'Mais opções' }).click()
  await pip.getByRole('group', { name: 'Mais opções' }).getByRole('button', { name: 'Claro' }).click()
  await expect(pip.locator('.le-raiz')).toHaveAttribute('data-tema', 'claro')
  await foto(pip, 'menu-tema-claro')
})
