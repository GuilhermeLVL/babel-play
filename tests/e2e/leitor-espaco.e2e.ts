import { expect, type Frame, type Page, test } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'

import { abrirTela, esperarParar, fecharSobreposicoes } from './_helpers'
import { vozDeMentira } from './_livro'

/**
 * O ESPAÇO DA PÁGINA NO LEITOR, COM A NAVEGAÇÃO SIMPLES (relato do dono, 30/11/2026, Alice no Mac a ~1350 px): duas colunas
 * e um PEDAÇO da terceira cortado na borda direita, o iChat por cima do texto, e cinco faixas empilhadas comendo a altura
 * (cabeçalho do app, barra do leitor, "você conhece", player do Ouvir e progresso).
 *
 * A causa da coluna cortada é o A± do app (`zoom` no `body`): o paginador mede com `getBoundingClientRect` (pixel já
 * escalado) e rola em pixel CSS. O teste lê o texto DE DENTRO do capítulo (o iframe do foliate) e confere que toda linha
 * que aparece na página aparece INTEIRA, em A−, 100% e A+; que nada flutua sobre o texto; que sobra a maior parte da
 * altura para a página; e o modo imersivo. O livro (longo, para paginar de verdade) e as fontes são do próprio teste.
 */

const ID = 'se-teste-espaco-da-pagina'
const EPUB = 'https://standardebooks.org/ebooks/teste/espaco/downloads/teste_espaco.epub'
const CATALOGO = {
  versao: 1,
  ano: 2026,
  anoLimite: 1955,
  geradoEm: '2026-10-26T12:00:00.000Z',
  livros: [
    {
      id: ID,
      titulo: 'O Espaço da Página',
      autores: [{ nome: 'Autora Antiga', anoMorte: 1900, idiomas: ['en'] }],
      tradutores: [],
      idioma: 'en',
      fonte: 'standard-ebooks',
      fonteId: 'teste/espaco',
      formatos: { epub: EPUB, pagina: 'https://standardebooks.org/ebooks/teste/espaco' },
      categorias: ['aventura'],
      classificacao: 'livre',
      nivel: 'A2',
      nivelDetalhe: { cobertura: 'A2', legibilidade: 'A2', amostras: 3 },
      palavras: 15_000,
      minutosEstimados: 83,
      popularidade: 1,
      downloads: 10,
      credito: 'Edição do Standard Ebooks (CC0).',
      licenca: 'Domínio público no Brasil (Lei 9.610, art. 41): Autora Antiga †1900.',
    },
  ],
  exclusoes: [],
}

/** Um capítulo LONGO (dezenas de páginas): frases diferentes, para cada linha ser reconhecível. */
function epub(): Buffer {
  const paragrafos = Array.from(
    { length: 120 },
    (_, i) =>
      `<p>Paragraph ${i + 1}: the girl walked along the quiet river and thought about the rabbit, the garden and the little golden key that opened the door number ${i + 1}.</p>`,
  ).join('')
  return Buffer.from(
    zipSync({
      mimetype: strToU8('application/epub+zip'),
      'META-INF/container.xml': strToU8(
        '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
      ),
      'OEBPS/c.opf': strToU8(
        '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="u"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="u">x</dc:identifier><dc:title>O Espaço da Página</dc:title><dc:creator>Autora Antiga</dc:creator><dc:language>en</dc:language></metadata><manifest><item id="c1" href="cap1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>',
      ),
      'OEBPS/cap1.xhtml': strToU8(
        `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>1</title></head><body><h2>Chapter one</h2>${paragrafos}</body></html>`,
      ),
    }),
  )
}

async function preparar(
  page: Page,
  o: { escala?: 'sm' | 'md' | 'lg'; navegacaoSimples?: boolean; selecaoFirme?: boolean } = {},
) {
  const flags: Record<string, { ligada: boolean }> = { leitor_destaque_vocab: { ligada: true } }
  if (o.selecaoFirme) flags.leitor_selecao_firme = { ligada: true }
  if (o.navegacaoSimples !== false) flags.navegacao_simples = { ligada: true }
  await page.route(/huggingface\.co|hf\.co|cdn-lfs/, (r) => r.abort())
  await page.route('**/api/flags', (r) => r.fulfill({ json: { flags } }))
  await page.route('**/catalogo/livros.json', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(CATALOGO) }),
  )
  await page.route('https://standardebooks.org/**', (r) =>
    r.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*', 'content-type': 'application/epub+zip' },
      body: epub(),
    }),
  )
  await page.addInitScript((escala) => {
    try {
      localStorage.setItem('babel.font_scale', escala)
      localStorage.removeItem(`leitor:posicao:cat:se-teste-espaco-da-pagina`)
    } catch {
      /* storage bloqueado */
    }
  }, o.escala ?? 'md')
}

async function abrirOLivro(page: Page) {
  await abrirTela(page, `/livros/${ID}/ler`)
  await expect(page.locator('[data-testid=leitor][data-estado=pronto]')).toBeVisible({ timeout: 30_000 })
  await fecharSobreposicoes(page)
  await expect.poll(() => capitulo(page)?.url() ?? null, { timeout: 15_000 }).not.toBeNull()
}

const capitulo = (page: Page): Frame | undefined => page.frames().find((f) => f.url().startsWith('blob:'))

/** Vira a página pelo botão do pé e espera o paginador assentar. */
async function virar(page: Page, vezes = 1) {
  const progresso = page.getByTestId('leitor-progresso')
  for (let i = 0; i < vezes; i++) {
    const antes = await progresso.textContent()
    await page.getByRole('button', { name: 'Próxima página' }).click()
    await expect.poll(() => progresso.textContent(), { timeout: 5000 }).not.toBe(antes)
  }
  await page.waitForTimeout(400)
}

/**
 * AS LINHAS DE TEXTO QUE APARECEM NA PÁGINA, E AS CORTADAS: cada retângulo de linha do capítulo (no iframe) que entra na
 * faixa visível do leitor tem de caber nela inteiro. Uma coluna desalinhada aparece como linhas que começam dentro e
 * terminam fora da borda (ou o contrário).
 */
async function linhasNaPagina(page: Page) {
  const motor = (await page.locator('.leitor-motor').boundingBox())!
  const quadro = capitulo(page)!
  const caixa = (await (await quadro.frameElement()).boundingBox())!
  /* A faixa visível em coordenadas do capítulo (a página sai do zoom do A±: as duas escalas são a mesma, 1). */
  const escala = caixa.width / (await quadro.evaluate(() => document.documentElement.scrollWidth || innerWidth))
  const vis = { l: (motor.x - caixa.x) / escala, r: (motor.x + motor.width - caixa.x) / escala }
  return quadro.evaluate((vis) => {
    const r = { linhas: 0, cortadas: [] as string[] }
    const andar = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const faixa = document.createRange()
    for (let n = andar.nextNode(); n; n = andar.nextNode()) {
      if (!n.textContent?.trim()) continue
      faixa.selectNodeContents(n)
      for (const q of faixa.getClientRects()) {
        /* Só conta a linha que APARECE: a borda de 16 px de cada lado é a margem do paginador (lá não há texto à vista,
           e o fim da coluna anterior pode encostar nela). */
        if (q.width < 2 || Math.min(q.right, vis.r - 16) - Math.max(q.left, vis.l + 16) < 8) continue
        r.linhas++
        if (q.left < vis.l - 1 || q.right > vis.r + 1)
          r.cortadas.push(
            `${n.textContent.trim().slice(0, 24)} [${Math.round(q.left - vis.l)}..${Math.round(q.right - vis.l)}]`,
          )
      }
    }
    return r
  }, vis)
}

for (const escala of ['sm', 'md', 'lg'] as const) {
  test(`A± ${escala}: a última coluna visível cabe inteira, nada de rolagem de lado`, async ({ page }) => {
    await preparar(page, { escala })
    await abrirOLivro(page)
    await virar(page, 3)
    const l = await linhasNaPagina(page)
    expect(l.linhas).toBeGreaterThan(5)
    expect(l.cortadas, 'linhas cortadas na borda da página').toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
}

test('nada flutua sobre o texto: nem o iChat nem outro controle cobre a página', async ({ page }) => {
  await preparar(page)
  await abrirOLivro(page)
  await virar(page)
  await expect(page.locator('.fab')).toBeHidden()
  const motor = (await page.locator('.leitor-motor').boundingBox())!
  const cobrem = await page.evaluate((m) => {
    const fora: string[] = []
    for (const e of document.querySelectorAll<HTMLElement>('body *')) {
      const cs = getComputedStyle(e)
      if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') continue
      if (cs.pointerEvents === 'none' || Number(cs.opacity) === 0) continue
      const r = e.getBoundingClientRect()
      if (r.width < 4 || r.height < 4) continue
      const x = Math.min(r.right, m.x + m.width) - Math.max(r.left, m.x)
      const y = Math.min(r.bottom, m.y + m.height) - Math.max(r.top, m.y)
      if (x > 2 && y > 2) fora.push(`${e.tagName}.${e.className}`)
    }
    return fora
  }, motor)
  expect(cobrem).toEqual([])
  /* O botão de virar não fica por baixo de nada. */
  const proxima = page.getByRole('button', { name: 'Próxima página' })
  const c = (await proxima.boundingBox())!
  const quem = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label') ?? null,
    { x: c.x + c.width / 2, y: c.y + c.height / 2 },
  )
  expect(quem).toBe('Próxima página')
})

test('a página fica com a altura: uma barra em cima (com a busca, o sino e o avatar) e uma embaixo', async ({
  page,
}, info) => {
  const celular = info.project.name.startsWith('mobile') || (page.viewportSize()?.width ?? 0) < 700
  await page.addInitScript(vozDeMentira)
  await preparar(page)
  await abrirOLivro(page)
  /* O cabeçalho do app não empilha sobre o leitor: os controles dele estão NA barra do leitor. */
  await expect(page.getByTestId('cabecalho-simples')).toHaveCount(0)
  const topo = page.locator('.leitor-topo')
  await expect(topo.getByTestId('navegacao-encaixada')).toHaveCount(1)
  await expect(topo.getByTestId('avatar-da-conta')).toBeVisible()
  if (!celular) {
    await expect(topo.getByTestId('busca-no-cabecalho')).toBeVisible()
    await expect(topo.getByTestId('sino')).toBeVisible()
  }
  const janela = page.viewportSize()!.height
  const altura = async () => (await page.locator('.leitor-motor').boundingBox())!.height
  /* As duas barras somam no máximo ~120 px (o celular baixo, como o iPhone 13 do WebKit, tem só 664 px). */
  expect(await altura()).toBeGreaterThanOrEqual(janela - 120)
  /* O avatar abre o menu da conta de sempre, dali da barra. */
  await page.getByTestId('avatar-da-conta').click()
  await expect(page.getByTestId('painel-da-conta')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('painel-da-conta')).toBeHidden()

  /* Com o Ouvir aberto, o player e o progresso dividem a faixa de baixo (de 1000 px para cima, numa linha só). */
  await page.getByTestId('leitor-ouvir').click()
  const barra = page.getByTestId('barra-do-narrador')
  await expect(barra).toBeVisible()
  await esperarParar(barra)
  const pe = (await page.locator('.leitor-pe').boundingBox())!
  const b = (await barra.boundingBox())!
  if (page.viewportSize()!.width >= 1000) expect(Math.abs(pe.y - b.y)).toBeLessThan(8)
  /* Com o player: de 1000 px para cima ele divide a linha do pé; abaixo empilha (no celular, duas fileiras de controles). */
  expect(await altura()).toBeGreaterThanOrEqual(janela - (page.viewportSize()!.width >= 1000 ? 130 : 225))
  /* Tudo da faixa de baixo à vista, dentro da janela. */
  expect(pe.y + pe.height).toBeLessThanOrEqual(janela + 1)
  expect(b.y + b.height).toBeLessThanOrEqual(janela + 1)
})

test('o "você conhece" é um chip no pé, que abre a frase inteira', async ({ page }) => {
  await page.route('**/api/vocab/vistas**', (r) =>
    r.fulfill({ json: { lang: 'en', chaves: ['the', 'girl', 'river', 'rabbit', 'garden', 'door'], truncado: false } }),
  )
  await page.route('**/api/sessions', (r) =>
    r.fulfill({
      json: [1, 2, 3].map((i) => ({
        id: `s-espaco-${i}`,
        title: `Sessão ${i}`,
        createdAt: Date.now(),
        sourceLang: 'en',
        wordCount: 40,
        status: 'done',
      })),
    }),
  )
  await preparar(page)
  await abrirOLivro(page)
  const chip = page.locator('.leitor-pe').getByTestId('cobertura-do-conteudo')
  await expect(chip).toBeVisible({ timeout: 15_000 })
  /* Nenhuma faixa inteira entre a barra e a página. */
  await expect(page.locator('.leitor > .cobertura')).toHaveCount(0)
  await chip.locator('summary').click()
  await expect(chip.locator('.cobertura-balao')).toBeVisible()
  await expect(chip.locator('.cobertura-balao')).toContainText('deste capítulo')
})

test('modo imersivo: as barras saem, a página fica com a janela, e voltam ao mover o ponteiro', async ({ page }) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 700,
    'o ponteiro é do computador; no celular as bordas trazem as barras',
  )
  await preparar(page)
  await abrirOLivro(page)
  await page.getByTestId('leitor-imersivo').click()
  await expect(page.locator('.leitor')).toHaveAttribute('data-imersivo', '')
  await page.mouse.move(600, 400)
  await expect(page.locator('.leitor')).toHaveAttribute('data-barras', 'ocultas', { timeout: 6000 })
  const janela = page.viewportSize()!.height
  await expect.poll(async () => (await page.locator('.leitor-motor').boundingBox())!.height).toBeGreaterThan(janela - 4)
  await expect(page.locator('.leitor-topo')).toHaveCSS('opacity', '0')
  /* O ponteiro chega à borda de cima: as barras voltam. */
  await page.mouse.move(600, 6)
  await page.mouse.move(610, 8)
  await expect(page.locator('.leitor')).not.toHaveAttribute('data-barras', 'ocultas')
  await expect(page.locator('.leitor-topo')).toHaveCSS('opacity', '1')
  await page.getByTestId('leitor-imersivo').click()
  await expect(page.locator('.leitor')).not.toHaveAttribute('data-imersivo', '')
})

test('com a navegação simples desligada, o trilho fica ao lado e o leitor continua inteiro na janela', async ({
  page,
}) => {
  await preparar(page, { navegacaoSimples: false })
  await abrirOLivro(page)
  await expect(page.getByTestId('navegacao-encaixada')).toHaveCount(0)
  const pe = (await page.locator('.leitor-pe').boundingBox())!
  expect(pe.y + pe.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1)
  await virar(page, 2)
  expect((await linhasNaPagina(page)).cortadas).toEqual([])
})

/**
 * AS CAMADAS QUE SE POSICIONAM PELO TRECHO (alças, balão, cartão) somam o retângulo do iframe ao de dentro: com o A± fora
 * de 100% elas também precisam de escala 1, ou a alça cai longe da palavra (proporcional à posição na tela).
 */
for (const escala of ['md', 'lg'] as const)
  test(`A± ${escala}: a alça do fim da seleção fica no fim do trecho`, async ({ page }) => {
    await preparar(page, { escala, selecaoFirme: true })
    await abrirOLivro(page)
    await virar(page)
    const quadro = capitulo(page)!
    const motor = (await page.locator('.leitor-motor').boundingBox())!
    const moldura = (await (await quadro.frameElement()).boundingBox())!
    /* A faixa da página à vista, em coordenadas do capítulo (escala 1: o leitor sai do zoom do A±). */
    const faixa = { l: motor.x - moldura.x + 20, r: motor.x + motor.width - moldura.x - 20 }
    const fim = await quadro.evaluate((faixa) => {
      /* Um parágrafo que comece na página à vista, na SEGUNDA metade dela (o erro de escala cresce com o x). */
      const ps = [...document.querySelectorAll('p')]
      const meio = (faixa.l + faixa.r) / 2
      const vis =
        ps.find((p) => {
          const r = p.getClientRects()[0]
          return !!r && r.left >= meio && r.right <= faixa.r
        }) ??
        ps.find((p) => {
          const r = p.getClientRects()[0]
          return !!r && r.left >= faixa.l && r.right <= faixa.r
        })
      if (!vis) return null
      const t = vis.firstChild!
      const r = document.createRange()
      r.setStart(t, 0)
      r.setEnd(t, 12)
      const sel = getSelection()!
      sel.removeAllRanges()
      sel.addRange(r)
      document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
      const rs = [...r.getClientRects()].filter((q) => q.width > 0)
      const u = rs[rs.length - 1]
      return { x: u.right, y: u.bottom }
    }, faixa)
    expect(fim).not.toBeNull()
    const alca = page.getByTestId('alca-fim')
    await expect(alca).toBeVisible({ timeout: 8000 })
    /* Onde o fim do trecho aparece na janela: a caixa do iframe (já escalada) mais a posição dentro dele, lidas DEPOIS de a
       barra do trecho abrir (no celular ela encolhe a página e o texto reflui). */
    await expect(async () => {
      const c2 = (await (await quadro.frameElement()).boundingBox())!
      const agora = await quadro.evaluate(() => {
        const rs = [...getSelection()!.getRangeAt(0).getClientRects()].filter((q) => q.width > 0)
        const u = rs[rs.length - 1]
        return { x: u.right, y: u.bottom }
      })
      const a = (await alca.boundingBox())!
      const alvo = { x: c2.x + agora.x, y: c2.y + agora.y }
      expect(Math.abs(a.x + a.width / 2 - alvo.x), `alça em x=${a.x}, fim do trecho em x=${alvo.x}`).toBeLessThan(30)
      expect(Math.abs(a.y - alvo.y), `alça em y=${a.y}, fim do trecho em y=${alvo.y}`).toBeLessThan(40)
    }).toPass({ timeout: 5000 })
  })
