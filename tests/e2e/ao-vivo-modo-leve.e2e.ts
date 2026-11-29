import { expect, type Page, test } from '@playwright/test'

import { botaoEncerrar, falar, iniciarCaptura } from './_captura'
import { abrirTela } from './_helpers'

/**
 * O AO VIVO DO DIA E O MODO LEVE, NO NAVEGADOR (openspec `economia-de-uso`, 2.5 e 2.6), com o microfone falso do Chromium
 * (`--use-fake-device-for-media-stream`) e as flags e o saldo do servidor SIMULADOS (`page.route`): nenhuma IA, nenhum banco.
 *
 *   · 40 e 90 min de uso: nenhum aviso, nenhum painel (a persona típica não faz nada);
 *   · o teto de 180 min atingido NO MEIO da captura: a captura segue (o "Encerrar" continua, o relógio anda), aparece o painel com
 *     as saídas (esperar, ganhar estudando) e nenhuma rota de nuvem de IA é chamada;
 *   · o perfil protegido vê o painel sem crédito, sem preço e sem minutos ganhos, mesmo com a flag de créditos ligada;
 *   · a flag `minutos_ao_vivo` desligada: o app é o de sempre (nada contado, nada guardado, nada perguntado).
 *
 * Os modelos NÃO baixam (Hugging Face cortado): a legenda vem da bancada (`__simFalas`); a regra de a tradução automática parar
 * e do toque ir só ao aparelho tem os testes de unidade (`tests/economia-modo-leve-traducao.test.ts` e `-gateway`).
 */
test.use({
  /* O NAVEGADOR EM SÃO PAULO, como o contador semeado. Sem isto o runner (UTC) pede o fuso UTC, o fuso gravado (SP há 48 h, além
     da carência de 24 h) é trocado e, entre 21h e 0h de SP, o dia vira e o contador zera: o teste só falhava nessas horas. */
  timezoneId: 'America/Sao_Paulo',
  permissions: ['microphone'],
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
})

const SP = 'America/Sao_Paulo'
const CHAVE = 'babel.minutos-ao-vivo'
/**
 * As rotas de IA da nuvem que levam CONTEÚDO (tradução, transcrição, tutor, assistente: POST) e os tradutores públicos: nenhuma pode ser
 * chamada. A sonda `GET /api/ai/stt/available` não leva nada e roda sempre.
 */
const NUVEM_DE_IA = /\/api\/(ai|tutor)\/|mymemory\.translated\.net/

interface Cenario {
  /** Minutos de Ao vivo já usados hoje. */
  usadoMin: number
  flagLigada?: boolean
  protegido?: boolean
  creditos?: boolean
}

async function preparar(page: Page, c: Cenario) {
  const { usadoMin, flagLigada = true, protegido = false, creditos = false } = c
  await page.route(/huggingface\.co|hf\.co|cdn-lfs/, (r) => r.abort())
  await page.route('**/api/flags', (r) =>
    r.fulfill({
      json: {
        flags: {
          ...(flagLigada ? { minutos_ao_vivo: { ligada: true }, ganhos_por_estudo: { ligada: true } } : {}),
          ...(creditos ? { creditos_de_uso: { ligada: true } } : {}),
        },
      },
    }),
  )
  const saldo = {
    dia: '2026-01-01',
    fuso: SP,
    ganhosMin: 0,
    semTeto: false,
    protegido,
    ganhosAtivos: !protegido,
    proximo: { tipo: 'meta', faltam: 3 },
  }
  const responder = (r: import('@playwright/test').Route) =>
    r.fulfill({ json: { ...saldo, dia: new Intl.DateTimeFormat('en-CA', { timeZone: SP }).format(new Date()) } })
  await page.route('**/api/me/minutos-ao-vivo*', responder)
  await page.route('**/api/me/ganhos-de-minutos', responder)
  /* O contador do aparelho: o dia de hoje em SP e o uso já feito. Só semeia uma vez por aba (a recarga não o refaz). */
  await page.addInitScript(
    ([chave, fuso, min]) => {
      if (sessionStorage.getItem('semeado-minutos')) return
      sessionStorage.setItem('semeado-minutos', '1')
      const dia = new Intl.DateTimeFormat('en-CA', { timeZone: fuso as string }).format(new Date())
      localStorage.setItem(
        chave as string,
        JSON.stringify({
          fuso: { fuso, desde: Date.now() - 48 * 3_600_000 },
          dia,
          usadoMs: (min as number) * 60_000,
          ganhosMin: 0,
          ganhosDia: null,
        }),
      )
    },
    [CHAVE, SP, usadoMin] as const,
  )
  const nuvem: string[] = []
  page.on('request', (r) => {
    if (NUVEM_DE_IA.test(r.url()) && (r.method() !== 'GET' || r.url().includes('mymemory')))
      nuvem.push(`${r.method()} ${r.url()}`)
  })
  return { nuvem }
}

const painel = (page: Page) => page.getByTestId('painel-do-modo-leve')

for (const min of [40, 90]) {
  test(`${min} min de uso: nenhum painel e a captura é a de sempre`, async ({ page }) => {
    const { nuvem } = await preparar(page, { usadoMin: min })
    await abrirTela(page, '/capturar')
    await iniciarCaptura(page)
    await falar(page, ['The coffee is on the table'])
    await page.waitForTimeout(6500) // mais que dois passos do contador
    await expect(painel(page)).toHaveCount(0)
    await expect(botaoEncerrar(page)).toBeVisible()
    expect(nuvem).toEqual([])
    const guardado = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), CHAVE)
    expect(guardado.usadoMs / 60_000).toBeGreaterThanOrEqual(min)
    expect(guardado.usadoMs / 60_000).toBeLessThan(min + 1)
  })
}

test('o teto atingido no meio da captura: a captura segue, o painel aparece e nenhuma rota de IA é chamada', async ({
  page,
}) => {
  const { nuvem } = await preparar(page, { usadoMin: 179.9 }) // 6 s antes do teto
  await abrirTela(page, '/capturar')
  await iniciarCaptura(page)
  await expect(painel(page)).toHaveCount(0)
  await falar(page, ['A frase que já existia no instante do teto'])

  await expect(painel(page)).toBeVisible({ timeout: 20_000 })
  await expect(painel(page)).toContainText('A legenda continua')
  await expect(painel(page).getByTestId('saida-esperar')).toContainText('volta amanhã, às 0h')
  await expect(painel(page).getByTestId('saida-estudar')).toContainText('meta do dia')
  await expect(painel(page).getByTestId('saida-creditos')).toHaveCount(0) // `creditos_de_uso` desligada

  // a captura NUNCA é cortada: o Encerrar segue à vista, a bancada ainda escreve fala e o contador continua somando
  await expect(botaoEncerrar(page)).toBeVisible()
  const lerUso = () => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? '{}').usadoMs ?? 0) as number, CHAVE)
  const antes = await lerUso()
  expect(antes / 60_000).toBeGreaterThan(180)
  await falar(page, ['Uma fala depois do teto'])
  await page.waitForTimeout(6500)
  await expect(botaoEncerrar(page)).toBeVisible()
  expect(await lerUso()).toBeGreaterThan(antes)
  expect(nuvem).toEqual([])
})

test('o perfil protegido no modo leve: só esperar e estudar, sem crédito, sem preço e sem minutos ganhos', async ({
  page,
}) => {
  const { nuvem } = await preparar(page, { usadoMin: 181, protegido: true, creditos: true })
  await abrirTela(page, '/capturar')
  await iniciarCaptura(page)
  await expect(painel(page)).toBeVisible({ timeout: 20_000 })
  await expect(painel(page).getByTestId('saida-creditos')).toHaveCount(0)
  const texto = (await painel(page).innerText()).toLowerCase()
  expect(texto).toContain('toque na frase')
  for (const proibido of ['r$', 'plano', 'crédito', 'preço', 'assin', 'comprar', 'rende mais'])
    expect(texto).not.toContain(proibido)
  await expect(botaoEncerrar(page)).toBeVisible()
  expect(nuvem).toEqual([])
})

test('o adulto com créditos ligados vê as três saídas, nesta ordem', async ({ page }) => {
  await preparar(page, { usadoMin: 181, creditos: true })
  await abrirTela(page, '/capturar')
  await iniciarCaptura(page)
  await expect(painel(page)).toBeVisible({ timeout: 20_000 })
  const ordem = await painel(page)
    .locator('li')
    .evaluateAll((lis) => lis.map((l) => (l as HTMLElement).dataset.testid))
  expect(ordem).toEqual(['saida-esperar', 'saida-estudar', 'saida-creditos'])
})

test('flag desligada: o app é o de sempre, nada é contado nem guardado', async ({ page }) => {
  await preparar(page, { usadoMin: 500, flagLigada: false })
  await abrirTela(page, '/capturar')
  await iniciarCaptura(page)
  await page.waitForTimeout(6500)
  await expect(painel(page)).toHaveCount(0)
  await expect(botaoEncerrar(page)).toBeVisible()
  expect(await page.evaluate((k) => localStorage.getItem(k), CHAVE)).toBeNull()
})
