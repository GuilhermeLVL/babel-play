import { type APIRequestContext, expect, type Page, test } from '@playwright/test'

import { comFlags, wavComTom } from './_interprete'

/**
 * FRASE POR FRASE NA SESSÃO (flag `frase_por_frase`, openspec `repetir-e-pausar-por-frase` 6.1): com um áudio de verdade
 * (tom sintético de 12 s, três falas de 3 s a cada 4 s), o modo repete a primeira fala 2 vezes, para o áudio na pausa de
 * repetir ("Sua vez") e segue para a fala seguinte. Sem a flag, o player é o de sempre (não repete nem pausa).
 *
 * Os instantes do `currentTime` são lidos do `<audio>` do player; nada depende de relógio de parede além do teto de espera.
 */
const FALAS = [0, 4000, 8000].map((t, idx) => ({
  idx,
  source: 'system',
  sourceLang: 'en',
  sourceText: `Sentence number ${idx} about grammar.`,
  targetLang: 'pt-BR',
  translatedText: `Frase número ${idx} sobre gramática.`,
  tStartMs: t,
  tEndMs: t + 3000,
}))

async function criarSessaoComAudio(request: APIRequestContext) {
  const criada = await request.post('/api/sessions', {
    data: {
      title: 'Frase por frase',
      kind: 'live',
      sourceLang: 'en',
      targetLang: 'pt-BR',
      status: 'done',
      durationMs: 12000,
      utterances: FALAS,
    },
  })
  expect(criada.ok()).toBe(true)
  const id = ((await criada.json()) as { id: string }).id
  const audio = await request.post(`/api/sessions/${id}/audio`, {
    headers: { 'content-type': 'audio/wav' },
    data: wavComTom(12),
  })
  expect(audio.ok(), await audio.text()).toBe(true)
  return id
}

async function abrir(page: Page, id: string, flags: Record<string, boolean>) {
  await comFlags(page, flags)
  await page.goto(`/sessao/${id}`)
  await expect(page.locator('.qs-fala').first()).toBeVisible({ timeout: 20_000 })
  await page.waitForTimeout(1500)
  const resgatar = page.getByRole('button', { name: 'Resgatar e continuar' })
  if (await resgatar.isVisible().catch(() => false)) await resgatar.click()
  await page.waitForTimeout(600)
  await expect(page.locator('audio').first()).toBeAttached({ timeout: 20_000 })
  await expect
    .poll(() => page.evaluate(() => (document.querySelector('audio') as HTMLAudioElement).duration), {
      timeout: 20_000,
    })
    .toBeGreaterThan(11)
}

/** Anota o `currentTime` e `paused` do áudio a cada 50 ms no navegador. */
async function vigiar(page: Page) {
  await page.evaluate(() => {
    const a = document.querySelector('audio') as HTMLAudioElement
    const w = window as unknown as { __amostras: Array<{ t: number; p: boolean; ms: number }> }
    w.__amostras = []
    const t0 = performance.now()
    setInterval(() => w.__amostras.push({ t: a.currentTime, p: a.paused, ms: performance.now() - t0 }), 50)
  })
}
const amostras = (page: Page) =>
  page.evaluate(() => (window as unknown as { __amostras: Array<{ t: number; p: boolean; ms: number }> }).__amostras)

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'o áudio é o mesmo nos três tamanhos: o computador basta')
  await page.route(/huggingface\.co|hf\.co|cdn-lfs/, (r) => r.abort())
})

test('com a flag: repete a primeira fala 2 vezes, espera a pessoa e segue para a seguinte', async ({
  page,
  request,
}) => {
  const id = await criarSessaoComAudio(request)
  await abrir(page, id, { frase_por_frase: true })

  await page.getByLabel('Frase por frase').check()
  await page.locator('.px-frase select').first().selectOption('2')
  await vigiar(page)
  await page.locator('[data-px="tocar"]').click()

  /* A pausa de repetir acende o aviso "Sua vez" e o áudio fica parado. */
  await expect(page.getByText('Sua vez: repita a frase em voz alta.')).toBeVisible({ timeout: 15_000 })
  expect(await page.evaluate(() => (document.querySelector('audio') as HTMLAudioElement).paused)).toBe(true)

  /* Depois da pausa ele segue para a fala 2 (começa em 4 s). */
  await expect
    .poll(() => page.evaluate(() => (document.querySelector('audio') as HTMLAudioElement).currentTime), {
      timeout: 15_000,
    })
    .toBeGreaterThanOrEqual(4)

  const a = await amostras(page)
  /* Repetiu: o tempo voltou ao começo da fala 1 depois de passar de 2,5 s. */
  const iPico = a.findIndex((s) => s.t >= 2.5)
  expect(iPico, 'a fala 1 tocou até perto do fim').toBeGreaterThanOrEqual(0)
  expect(
    a.slice(iPico).some((s) => s.t < 0.6),
    'a fala 1 voltou ao começo (repetição)',
  ).toBe(true)
})

test('sem a flag: o player é o de sempre (sem o modo, sem repetir nem pausar)', async ({ page, request }) => {
  const id = await criarSessaoComAudio(request)
  await abrir(page, id, {})
  await expect(page.getByLabel('Frase por frase')).toHaveCount(0)
  await vigiar(page)
  await page.locator('[data-px="tocar"]').click()
  await page.waitForTimeout(5000)
  const a = await amostras(page)
  /* Passou da primeira fala sem voltar atrás: o tempo só cresce. */
  expect(a.some((s) => s.t > 3.2)).toBe(true)
  for (let i = 1; i < a.length; i++) expect(a[i].t).toBeGreaterThanOrEqual(a[i - 1].t - 0.01)
  await expect(page.getByText('Sua vez: repita a frase em voz alta.')).toHaveCount(0)
})
