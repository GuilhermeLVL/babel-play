/**
 * Os jobs de navegador do ci.yml rodam DENTRO da imagem oficial do Playwright (15/12/2026), em vez de
 * instalar o Chromium e as dependências do sistema a cada execução (o `apt` caía com código 100 ou
 * estourava o tempo antes do primeiro teste). A imagem só serve se for da MESMA versão do
 * `@playwright/test` do lockfile: com outra, o Playwright procura uma build do Chromium que a imagem
 * não tem e o job cai em "Executable doesn't exist". Aqui a tag é conferida contra o lockfile, para um
 * bump do Dependabot quebrar este teste, e não a CI de todos os PRs seguintes.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

type Passo = { name?: string; uses?: string; run?: string; with?: Record<string, unknown> }
type Job = { container?: { image?: string; options?: string }; steps: Passo[] }
type Workflow = { jobs: Record<string, Job> }

const RAIZ = join(__dirname, '..')
const ci = yaml.load(readFileSync(join(RAIZ, '.github/workflows/ci.yml'), 'utf8')) as Workflow
const lock = JSON.parse(readFileSync(join(RAIZ, 'package-lock.json'), 'utf8')) as {
  packages: Record<string, { version?: string }>
}
const versao = lock.packages['node_modules/@playwright/test']!.version!

/** Todo job que roda `playwright test` (o `--list` do `estatico` não abre navegador). */
const jobsDeNavegador = Object.entries(ci.jobs).filter(([, job]) =>
  job.steps.some((p) => /\bplaywright test\b/.test(p.run ?? '') && !/--list\b/.test(p.run ?? '')),
)

describe('ci.yml: e2e na imagem oficial do Playwright', () => {
  it('acha os jobs de navegador', () => {
    expect(jobsDeNavegador.map(([nome]) => nome).sort()).toEqual(['e2e', 'e2e-estatica', 'e2e-publico'])
  })

  it.each(jobsDeNavegador)('%s roda na imagem da versão exata do lockfile', (_nome, job) => {
    expect(job.container?.image).toBe(`mcr.microsoft.com/playwright:v${versao}-noble`)
    // O usuário do runner (dono do workspace) e memória compartilhada do host para o Chromium.
    expect(job.container?.options).toMatch(/--user 1001\b/)
    expect(job.container?.options).toMatch(/--ipc=host\b/)
  })

  it.each(jobsDeNavegador)('%s não instala navegador nem guarda cache dele', (_nome, job) => {
    for (const p of job.steps) {
      expect(p.run ?? '').not.toMatch(/playwright install/)
      expect(String(p.with?.path ?? '')).not.toMatch(/ms-playwright/)
    }
  })

  it.each(jobsDeNavegador)('%s continua no Node 22 da CI (a imagem traz outro)', (_nome, job) => {
    const node = job.steps.find((p) => p.uses?.startsWith('actions/setup-node@'))
    expect(node?.with?.['node-version']).toBe(22)
  })
})
