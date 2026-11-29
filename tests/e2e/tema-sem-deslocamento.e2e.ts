import { expect, type Locator, type Page, test } from '@playwright/test'

import { assentar, clicarRobusto, fecharSobreposicoes } from './_helpers'

/**
 * PROVAR UM TEMA NÃO MEXE NA TELA (bug do dono na produção, 29/11/2026: Safari no Mac, Personalizar › Coleção).
 *
 * Tocar num tema pinta o app inteiro com ele. Os temas trazem a própria fonte de títulos (Archivo, Inter, Baloo 2,
 * Silkscreen…), e o ateliê (vitrine + grade de temas) tinha a largura do CONTEÚDO (o palco do Personalizar alinha os
 * blocos em `start`): com a fonte do tema, a largura mudava, a grade passava de 3 para 4 ou 5 colunas, os cartões
 * mudavam de tamanho, a vitrine "Como está agora" encolhia ou crescia, e a rolagem pulava (a altura da grade mudava).
 *
 * Aqui se mede (getBoundingClientRect) a barra de abas, o título "Temas", a vitrine e cada cartão, e o `scrollTop` do
 * palco, antes e depois de provar temas de fontes diferentes, e de equipar um. Tolerância: 1 px. Com a navegação nova
 * (`navegacao_simples`) e com a antiga.
 */

type Caixa = [number, number, number, number]
/** Caixas em coordenadas do CONTEÚDO do palco (somam a rolagem): a rolagem é medida à parte, em cada toque. */
interface Geometria {
  abas: Caixa
  titulo: Caixa
  vitrine: Caixa
  cartoes: Caixa[]
}

async function abrirColecao(page: Page, navegacaoSimples: boolean) {
  await page.route(/huggingface\.co|hf\.co|cdn-lfs/, (r) => r.abort())
  await page.route('**/api/flags', (r) =>
    r.fulfill({ json: { flags: navegacaoSimples ? { navegacao_simples: { ligada: true } } : {} } }),
  )
  await page.goto('/loja/colecao')
  await expect(page.getByRole('main')).toBeVisible({ timeout: 20_000 })
  await assentar(page)
  await fecharSobreposicoes(page)
  await expect(page.locator('.px-temas-grade > button').first()).toBeVisible({ timeout: 20_000 })
  await page.evaluate(() => document.fonts.ready)
}

const rolagem = (page: Page) => page.evaluate(() => document.querySelector('.q-palco')!.scrollTop)

async function assentarTema(page: Page) {
  /* A revelação em círculo (View Transition) e a fonte do tema terminam antes da medida. */
  await page.waitForFunction(() => !document.documentElement.classList.contains('q-vt'))
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(150)
}

async function medir(page: Page): Promise<Geometria> {
  await assentarTema(page)
  return page.evaluate(() => {
    const palco = document.querySelector('.q-palco')!
    const topo = palco.getBoundingClientRect().top - palco.scrollTop
    const caixa = (el: Element | null): [number, number, number, number] => {
      const b = el!.getBoundingClientRect()
      return [b.x, b.y - topo, b.width, b.height]
    }
    return {
      abas: caixa(document.querySelector('[role="tablist"][aria-label="Personalizar"]')),
      titulo: caixa(document.querySelector('.px-temas h2')),
      vitrine: caixa(document.querySelector('[data-testid="vitrine-da-colecao"]')),
      cartoes: [...document.querySelectorAll('.px-temas-grade > button')].map(caixa),
    }
  })
}

/**
 * Toca como a pessoa: no ponto do botão que está à vista, sem o `click()` do Playwright (que rola até o alvo e
 * esconderia o pulo). Mede logo antes e depois: com a mesma rolagem, nada pode ter saído do lugar (a vitrine é
 * `sticky`, por isso entra aqui e não na comparação com o começo). Para medir, o ponteiro fica 6 px à esquerda do
 * alvo, no vão entre os blocos: o hover ergue o cartão (e encolhe as linhas do rodapé) por `transform`, de propósito.
 */
async function tocar(page: Page, alvo: Locator, contexto: string): Promise<Geometria> {
  await fecharSobreposicoes(page)
  /* Bem à vista (no meio), como quem toca num cartão que está vendo: rente à borda, o navegador rola o foco. */
  await alvo.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  /* E com a tela parada (as animações de entrar na vista terminam antes do toque). */
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  )
  const b = (await alvo.boundingBox())!
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2]
  await page.mouse.move(b.x - 6, y)
  const antes = await medir(page)
  const rolagemAntes = await rolagem(page)
  await page.mouse.click(x, y)
  await page.mouse.move(b.x - 6, y)
  const depois = await medir(page)
  expect(Math.abs((await rolagem(page)) - rolagemAntes), `${contexto}: a rolagem pulou`).toBeLessThanOrEqual(1)
  compararGeometria(antes, depois, contexto, true)
  return depois
}

/**
 * Tolerância de 1 px. A LARGURA da barra de abas não entra: ela é a soma dos rótulos na fonte de texto do tema
 * (Geist no Vercel, a do sistema no Notion) e varia uns 4 px na borda direita, sem nada ao lado para empurrar.
 */
function compararGeometria(antes: Geometria, depois: Geometria, contexto: string, comAVitrine: boolean) {
  const perto = (a: number[], b: number[], nome: string, indices = [0, 1, 2, 3]) => {
    for (const i of indices)
      expect(Math.abs(a[i] - b[i]), `${contexto}: ${nome} mudou (${a.join(',')} → ${b.join(',')})`).toBeLessThanOrEqual(
        1,
      )
  }
  perto(antes.abas, depois.abas, 'a barra de abas', [0, 1, 3])
  perto(antes.titulo, depois.titulo, 'o título "Temas"')
  perto(antes.vitrine, depois.vitrine, 'a vitrine "Como está agora"', comAVitrine ? [0, 1, 2, 3] : [0, 2, 3])
  expect(depois.cartoes.length).toBe(antes.cartoes.length)
  antes.cartoes.forEach((c, i) => perto(c, depois.cartoes[i], `o cartão ${i + 1} da grade`))
}

/** Fontes de título diferentes: Inter (Linear), Baloo 2 (Jardim), Silkscreen (Fliperama), serifa (Papel); e a fonte de
    texto do sistema (Notion). */
const PROVAS = ['linear', 'jardim', 'fliperama', 'papel', 'notion'] as const

for (const navegacaoSimples of [true, false]) {
  const nav = navegacaoSimples ? 'navegação nova' : 'navegação antiga'

  test(`provar temas não desloca a Coleção (${nav})`, async ({ page }) => {
    test.slow()
    await abrirColecao(page, navegacaoSimples)
    const antes = await medir(page)
    for (const id of PROVAS) {
      const depois = await tocar(page, page.locator(`.px-temas-grade [data-px-tema="${id}"]`), `prova de ${id}`)
      await expect(page.locator('html')).toHaveAttribute('data-theme', id)
      compararGeometria(antes, depois, `prova de ${id}`, false)
    }
    /* "Voltar ao tema equipado" também não desloca. */
    const volta = await tocar(page, page.getByTestId('vitrine-da-colecao').locator('button[data-px-tema]'), 'volta')
    compararGeometria(antes, volta, 'volta ao equipado', false)
  })
}

test('equipar um tema não desloca a Coleção', async ({ page }) => {
  test.slow()
  /* Quem começa só tem o tema da casa: a liberação de desenvolvimento (só no Vite de dev, o servidor do e2e) abre
     os outros para que haja o que equipar. */
  await page.addInitScript(() => localStorage.setItem('babel.liberado', '1'))
  await abrirColecao(page, true)
  const equipado = await page.locator('html').getAttribute('data-theme')
  const antes = await medir(page)
  const grade = page.locator('.px-temas-grade')
  const outro = grade.locator('button[aria-pressed="false"]').filter({ hasText: 'Na sua coleção' }).first()
  await expect(outro, 'quem começa tem mais de um tema').toBeVisible()
  const id = (await outro.getAttribute('data-px-tema'))!
  const vitrine = page.getByTestId('vitrine-da-colecao')
  try {
    await tocar(page, outro, `prova de ${id}`)
    const depois = await tocar(page, vitrine.locator('[data-px="equipar"]'), `equipar ${id}`)
    await expect(vitrine.getByText('Equipado')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-theme', id)
    compararGeometria(antes, depois, `equipar ${id}`, false)
  } finally {
    /* O tema é da conta: devolve o de antes para a suíte seguinte. */
    if (equipado && equipado !== id) {
      await clicarRobusto(page, grade.locator(`[data-px-tema="${equipado}"]`))
      await clicarRobusto(page, vitrine.locator('[data-px="equipar"]'))
      await expect(page.locator('html')).toHaveAttribute('data-theme', equipado)
    }
  }
})
