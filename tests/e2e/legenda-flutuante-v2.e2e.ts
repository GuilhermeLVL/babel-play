import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, type FrameLocator, type Page, test } from '@playwright/test'

import { iniciarCaptura } from './_captura'
import { abrirTela, clicarRobusto } from './_helpers'

/**
 * A LEGENDA FLUTUANTE V2, "MODO ESTUDO" (openspec `legenda-flutuante-v2`), com a flag `legenda_flutuante_v2` LIGADA pela
 * resposta de `GET /api/flags` (o banco segue com ela desligada) e as falas da bancada (`window.__simFalas`).
 *
 *  - desktop-1280: a Document PiP SIMULADA como em `legenda-pip.e2e.ts` (a janela de um `<iframe>` do tamanho pedido).
 *    Nos tamanhos P (320×180), M (480×270) e G (640×360): nenhum controle sai da janela e no máximo quatro à vista; a fala
 *    longa nunca é cortada sem aviso (a lista rola, com a sombra no alto); a pequena mostra só a atual e a anterior; tocar a
 *    palavra a põe em "Palavras desta sessão" e salvar ficha de verdade; "N novas" ao rolar para cima; o menu tem a letra e
 *    "Voltar ao Frasy". Sem Document PiP, o MESMO desenho fica numa caixa dentro do app.
 *  - mobile-375: o botão "Legendas flutuantes" aparece (hoje some abaixo de 720 px) e abre a mesma legenda dentro do app,
 *    embaixo, com as palavras em fichas, sem rolagem de lado.
 *
 * [R] Fica para o Chrome real (a Document PiP não existe no Playwright): tocar a palavra na janela de verdade e o "Voltar
 * ao Frasy" trazer a aba do app para a frente.
 *
 * Com `LEG_V2_SHOTS=<pasta>`, fotografa P/M/G e o celular, no escuro e no claro.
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

const LONGA: [string, string] = [
  'So what I was trying to say before we got interrupted is that the whole project depends on whether the team in London can deliver the new interface by the end of the month, because otherwise the launch moves to January.',
  'Então, o que eu estava tentando dizer antes de sermos interrompidos é que o projeto todo depende de a equipe de Londres entregar a nova interface até o fim do mês, porque senão o lançamento vai para janeiro.',
]
const FRASES: Array<[string, string]> = [
  ['Did you see the final round last night?', 'Você viu a rodada final ontem à noite?'],
  ['Yeah, the last goal was absolutely unbelievable.', 'Sim, o último gol foi inacreditável.'],
  ['We should watch the next match together.', 'A gente devia assistir ao próximo jogo junto.'],
  ['Bring snacks, I will take care of the drinks.', 'Traga petiscos, eu cuido das bebidas.'],
]

const falarTraduzido = (page: Page, pares: Array<[string, string]>) =>
  page.evaluate(
    (ps) =>
      (window as unknown as { __simFalas: (t: string[], f?: string, l?: string, tr?: string[]) => number }).__simFalas(
        ps.map((p) => p[0]),
        undefined,
        'en',
        ps.map((p) => p[1]),
      ),
    pares,
  )

const botaoDasFlutuantes = (page: Page) =>
  page.getByRole('toolbar', { name: 'Controles da captura' }).getByRole('button', { name: 'Legendas flutuantes' })

const PASTA = process.env.LEG_V2_SHOTS
const tema = (page: Page, escuro: boolean) =>
  page.evaluate((e) => document.documentElement.classList.toggle('dark', e), escuro)

/** Liga só a `legenda_flutuante_v2` na resposta das flags (as outras seguem como o servidor disse). */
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

/** A Document PiP simulada: a janela de um iframe, do tamanho pedido, por cima da página (a de `legenda-pip.e2e.ts`). */
function simularDocumentPiP() {
  const api = {
    requestWindow({ width, height }: { width: number; height: number }) {
      const f = document.createElement('iframe')
      f.id = 'pip-simulada'
      f.title = 'PiP simulada'
      f.style.cssText = `position:fixed;left:16px;top:16px;width:${width}px;height:${height}px;border:0;z-index:2147483647;box-shadow:0 0 0 1px #888`
      document.body.appendChild(f)
      const w = f.contentWindow!
      Object.defineProperty(w, 'outerWidth', { configurable: true, get: () => w.innerWidth })
      Object.defineProperty(w, 'outerHeight', { configurable: true, get: () => w.innerHeight })
      ;(w as unknown as { resizeTo: (a: number, b: number) => void }).resizeTo = (a, b) => {
        f.style.width = `${a}px`
        f.style.height = `${b}px`
      }
      ;(w as unknown as { close: () => void }).close = () => {
        if (!f.isConnected) return
        w.dispatchEvent(new Event('pagehide'))
        f.remove()
      }
      ;(window as unknown as { __pipPedidos: unknown[] }).__pipPedidos.push({ width, height })
      return Promise.resolve(w)
    },
  }
  ;(window as unknown as { __pipPedidos: unknown[] }).__pipPedidos = []
  Object.defineProperty(window, 'documentPictureInPicture', { configurable: true, value: api })
}

const redimensionar = (page: Page, largura: number, altura: number) =>
  page.evaluate(
    ([l, a]) => {
      const f = document.getElementById('pip-simulada') as HTMLIFrameElement
      f.style.width = `${l}px`
      f.style.height = `${a}px`
    },
    [largura, altura] as const,
  )

/** As medidas que provam os S1: botões dentro da janela, quantos à vista, e a fala longa rolando com aviso. */
const medidasDaJanela = (page: Page) =>
  page.evaluate(() => {
    const f = document.getElementById('pip-simulada') as HTMLIFrameElement
    const w = f.contentWindow!
    const d = w.document
    const botoes = [...d.querySelectorAll<HTMLElement>('.le-topo button')].filter((b) => b.offsetParent !== null)
    const fora = botoes.filter((b) => {
      const r = b.getBoundingClientRect()
      return r.left < 0 || r.right > w.innerWidth + 0.5 || r.top < 0 || r.bottom > w.innerHeight + 0.5
    })
    const menor = Math.min(
      ...botoes.map((b) => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)),
    )
    const lista = d.querySelector<HTMLElement>('.le-lista')!
    const topo = d.querySelector<HTMLElement>('.le-topo')!.getBoundingClientRect()
    const primeira = d.querySelector<HTMLElement>('.le-item .le-o')?.getBoundingClientRect()
    return {
      botoes: botoes.length,
      fora: fora.map((b) => b.getAttribute('aria-label')),
      menor,
      itens: d.querySelectorAll('.le-item').length,
      rola: lista.scrollHeight > lista.clientHeight + 1,
      noFim: lista.scrollHeight - lista.scrollTop - lista.clientHeight < 24,
      temAcima: lista.classList.contains('tem-acima'),
      /* Nada por cima do texto: o topo termina antes de a lista começar. */
      topoAntesDaLista: topo.bottom <= lista.getBoundingClientRect().top + 0.5,
      textoAbaixoDoTopo: !primeira || primeira.top >= topo.bottom - 0.5 || lista.scrollTop > 0,
      tam: d.querySelector('.le-raiz')?.getAttribute('data-tam'),
    }
  })

async function foto(page: Page, nome: string, seletor = '#pip-simulada') {
  if (!PASTA) return
  mkdirSync(PASTA, { recursive: true })
  await page.waitForTimeout(250)
  await page.locator(seletor).screenshot({ path: join(PASTA, `${nome}.png`) })
}

test.beforeEach(async ({ page }) => {
  await page.route(/huggingface\.co|hf\.co|cdn-lfs/, (r) => r.abort())
  await page.addInitScript(() => {
    const md = navigator.mediaDevices
    if (md) md.getSupportedConstraints = () => ({}) as MediaTrackSupportedConstraints
    if (sessionStorage.getItem('v2-limpo')) return
    sessionStorage.setItem('v2-limpo', '1')
    for (const k of ['babel.legendasFlutuantes.tamanhos', 'frasy.legendaFlutuanteV2', 'theme'])
      localStorage.removeItem(k)
  })
  await comAV2(page)
})

test('v2 na Document PiP: P, M e G sem estourar, fala longa rolando, palavra salva, "N novas" e o menu', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'a Document PiP é do computador; o celular tem o teste dele')
  test.slow()
  await page.addInitScript(simularDocumentPiP)
  await abrirTela(page, '/capturar')
  await tema(page, true)
  await iniciarCaptura(page)
  await falarTraduzido(page, [...FRASES.slice(0, 3), LONGA, FRASES[3]])

  await clicarRobusto(page, botaoDasFlutuantes(page))
  const pip: FrameLocator = page.frameLocator('#pip-simulada')
  const regiao = pip.getByRole('region', { name: 'Legendas flutuantes' })
  await expect(regiao).toBeVisible()
  /* Pedida UMA vez, no tamanho da v2 (M). */
  expect(await page.evaluate(() => (window as unknown as { __pipPedidos: unknown[] }).__pipPedidos)).toEqual([
    { width: 480, height: 270 },
  ])
  await expect(regiao.locator('.le-item').last()).toContainText('drinks', { timeout: 20_000 })
  await expect(pip.getByRole('toolbar', { name: 'Controles da legenda' }).getByText('Ao vivo')).toBeVisible()

  for (const [nome, l, a] of [
    ['G', 640, 360],
    ['M', 480, 270],
    ['P', 320, 180],
  ] as const) {
    await redimensionar(page, l, a)
    await expect(regiao).toHaveAttribute('data-tam', nome)
    const m = await medidasDaJanela(page)
    expect(m.fora, `${nome}: nenhum controle fora da janela`).toEqual([])
    expect(m.botoes, `${nome}: no máximo quatro controles à vista`).toBeLessThanOrEqual(4)
    expect(m.menor, `${nome}: alvo de pelo menos 36 px`).toBeGreaterThanOrEqual(36)
    expect(m.topoAntesDaLista, `${nome}: o topo não cobre a lista`).toBe(true)
    expect(m.noFim, `${nome}: a lista segue o fim`).toBe(true)
    if (nome === 'P') expect(m.itens, 'P: só a fala atual e a anterior').toBe(2)
    if (nome === 'G') await expect(pip.getByRole('complementary', { name: 'Palavras desta sessão' })).toBeVisible()
    for (const escuro of [true, false]) {
      await tema(page, escuro)
      await foto(page, `v2-${nome}-${escuro ? 'escuro' : 'claro'}`)
    }
    await tema(page, true)
  }

  /* A fala longa na pequena: a lista rola (nunca corta sem aviso), com a sombra no alto. */
  await falarTraduzido(page, [LONGA])
  await expect.poll(async () => (await medidasDaJanela(page)).rola).toBe(true)
  const longa = await medidasDaJanela(page)
  expect(longa.temAcima, `P: há texto acima, e a borda de cima avisa ${JSON.stringify(longa)}`).toBe(true)
  expect(longa.noFim).toBe(true)
  await foto(page, 'v2-P-fala-longa')

  /* M: tocar a palavra abre a gaveta com ela; salvar ficha de verdade (o que o fichamento disse). */
  await redimensionar(page, 480, 270)
  await expect(regiao).toHaveAttribute('data-tam', 'M')
  await falarTraduzido(page, [FRASES[3]])
  await pip.locator('.le-item').last().locator('[data-palavra="drinks"]').click()
  const gaveta = pip.getByRole('complementary', { name: 'Palavras desta sessão' })
  await expect(gaveta).toBeVisible()
  await expect(gaveta.locator('[data-chave="drinks"]')).toBeVisible()
  await foto(page, 'v2-M-palavra')
  const salvar = gaveta.getByRole('button', { name: 'Salvar drinks no vocabulário' })
  await salvar.click()
  await expect(gaveta.locator('[data-chave="drinks"] .le-ic[aria-pressed="true"]')).toHaveAttribute(
    'aria-label',
    /^drinks: "drinks" /,
    { timeout: 15_000 },
  )
  await page.keyboard.press('Escape')

  /* "N novas": rolar para cima para de seguir; falas novas contam; o botão (ou End) volta ao fim. */
  await page.evaluate(() => {
    const d = (document.getElementById('pip-simulada') as HTMLIFrameElement).contentDocument!
    const l = d.querySelector<HTMLElement>('.le-lista')!
    l.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, bubbles: true }))
    l.scrollTop = 0
    l.dispatchEvent(new Event('scroll'))
  })
  await falarTraduzido(page, FRASES.slice(0, 2))
  const novas = pip.getByRole('button', { name: /2 novas/ })
  await expect(novas).toBeVisible({ timeout: 10_000 })
  await foto(page, 'v2-M-novas')
  await novas.click()
  await expect(novas).toHaveCount(0)
  expect((await medidasDaJanela(page)).noFim).toBe(true)

  /* Teclado: Espaço pausa (o topo diz), + aumenta a letra (guardada), End volta. */
  await regiao.click({ position: { x: 4, y: 4 } })
  await page.keyboard.press('Space')
  await expect(pip.getByText('Pausada')).toBeVisible()
  await page.keyboard.press('End')
  await expect(pip.getByText('Ao vivo')).toBeVisible()
  await page.keyboard.press('+')
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('frasy.legendaFlutuanteV2') || '{}').escala))
    .toBe(1.1)

  /* O menu "Mais": a letra e "Voltar ao Frasy" ([R] no Chrome real); os atalhos escritos. */
  await pip.getByRole('button', { name: 'Mais opções' }).click()
  const menu = pip.getByRole('group', { name: 'Mais opções' })
  await expect(menu.getByRole('button', { name: 'Voltar ao Frasy' })).toBeVisible()
  await expect(menu.getByRole('button', { name: 'Letra maior (+)' })).toBeVisible()
  await foto(page, 'v2-M-menu')
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)

  /* Fechar pela janela: o iframe sai. */
  await pip.getByRole('button', { name: 'Fechar as legendas flutuantes' }).click()
  await expect(page.locator('#pip-simulada')).toHaveCount(0)
})

test('v2 sem Document PiP no computador: o mesmo desenho numa caixa dentro do app', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'o caminho sem PiP do computador')
  test.slow()
  await page.addInitScript(() => {
    delete (window as unknown as { documentPictureInPicture?: unknown }).documentPictureInPicture
    Object.defineProperty(document, 'pictureInPictureEnabled', { configurable: true, get: () => false })
  })
  await abrirTela(page, '/capturar')
  await iniciarCaptura(page)
  await falarTraduzido(page, FRASES)
  await clicarRobusto(page, botaoDasFlutuantes(page))
  const caixa = page.getByTestId('legenda-estudo-no-app')
  await expect(caixa).toBeVisible()
  await expect(caixa).toBeInViewport()
  await expect(caixa.locator('.le-raiz')).toHaveAttribute('data-encaixe', 'painel')
  await expect(caixa.locator('.le-item').last()).toContainText('drinks', { timeout: 20_000 })
  await expect(page.locator('.leg-flut')).toHaveCount(0)
  await foto(page, 'v2-sem-pip-caixa', '[data-testid="legenda-estudo-no-app"]')
  await caixa.getByRole('button', { name: 'Fechar as legendas flutuantes' }).click()
  await expect(caixa).toHaveCount(0)
})

test('v2 no celular: o botão aparece e abre a mesma legenda dentro do app, embaixo, com fichas', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile-375', 'o celular')
  test.slow()
  await abrirTela(page, '/capturar')
  await tema(page, true)
  await iniciarCaptura(page)
  const botao = botaoDasFlutuantes(page)
  await expect(botao).toBeVisible()
  await clicarRobusto(page, botao)
  const caixa = page.getByTestId('legenda-estudo-no-app')
  await expect(caixa).toBeVisible()
  await expect(caixa.locator('.le-raiz')).toHaveAttribute('data-encaixe', 'celular')
  await falarTraduzido(page, [...FRASES, LONGA])
  await expect(caixa.locator('.le-item').last()).toContainText('January', { timeout: 20_000 })
  /* Alvos de 44 px no toque, nada para fora da tela, sem rolagem de lado. */
  const m = await page.evaluate(() => {
    const botoes = [...document.querySelectorAll<HTMLElement>('[data-testid="legenda-estudo-no-app"] .le-topo button')]
    return {
      menor: Math.min(...botoes.map((b) => b.getBoundingClientRect().height)),
      fora: botoes.filter((b) => b.getBoundingClientRect().right > window.innerWidth + 0.5).length,
      ladoALado: document.documentElement.scrollWidth > window.innerWidth + 1,
      botoes: botoes.length,
    }
  })
  expect(m.menor).toBeGreaterThanOrEqual(44)
  expect(m.fora).toBe(0)
  expect(m.botoes).toBeLessThanOrEqual(4)
  expect(m.ladoALado).toBe(false)
  /* A faixa fica acima dos controles da captura: o Encerrar continua à mão (nada o cobre). */
  const encerrarLivre = await page.evaluate(() => {
    const b = document.querySelector<HTMLElement>('[data-testid="encerrar-captura"]')!
    const r = b.getBoundingClientRect()
    return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
  })
  expect(encerrarLivre).toBe(true)
  /* Tocar a palavra: ela vira ficha no rodapé. */
  await caixa.locator('.le-item [data-palavra="drinks"]').first().click()
  await expect(
    caixa.getByRole('complementary', { name: 'Palavras desta sessão' }).locator('[data-chave="drinks"]'),
  ).toBeVisible()
  for (const escuro of [true, false]) {
    await tema(page, escuro)
    if (PASTA) {
      mkdirSync(PASTA, { recursive: true })
      await page.waitForTimeout(250)
      await page.screenshot({ path: join(PASTA, `v2-celular-${escuro ? 'escuro' : 'claro'}.png`) })
    }
  }
  await caixa.getByRole('button', { name: 'Fechar as legendas flutuantes' }).click()
  await expect(caixa).toHaveCount(0)
})
