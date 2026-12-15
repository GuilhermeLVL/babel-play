/**
 * Dependabot agrupado + auto-merge do que é seguro (item 6 da esteira, 15/12/2026). A regra de
 * "o que é seguro" mora no trecho de shell+jq do workflow: aqui ele RODA de verdade contra o JSON
 * que o `dependabot/fetch-metadata` produz. O resto confere a fiação: só o Dependabot dispara, sem
 * `pull_request_target`, permissões mínimas, actions fixadas por SHA e os `ignore` que seguram o
 * que quebra (pglite, runtime de IA).
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import yaml from 'js-yaml'
import { afterAll, describe, expect, it } from 'vitest'

type Passo = { id?: string; name?: string; uses?: string; if?: string; run?: string; env?: Record<string, string> }
type Job = { if?: string; permissions?: Record<string, string>; steps: Passo[] }
type Workflow = { on: Record<string, unknown>; permissions?: Record<string, string>; jobs: Record<string, Job> }
type Ignore = { 'dependency-name': string; versions?: string[]; 'update-types'?: string[] }
type Grupo = { 'dependency-type'?: string; 'update-types'?: string[]; patterns?: string[] }
type Atualizacao = {
  'package-ecosystem': string
  schedule: { interval: string; day?: string; time?: string; timezone?: string }
  'open-pull-requests-limit'?: number
  groups?: Record<string, Grupo>
  ignore?: Ignore[]
}

const RAIZ = join(__dirname, '..')
const textoWorkflow = readFileSync(join(RAIZ, '.github/workflows/dependabot-auto-merge.yml'), 'utf8')
const workflow = yaml.load(textoWorkflow) as Workflow
const job = workflow.jobs['auto-merge']
const config = yaml.load(readFileSync(join(RAIZ, '.github/dependabot.yml'), 'utf8')) as { updates: Atualizacao[] }
const npm = config.updates.find((u) => u['package-ecosystem'] === 'npm')!
const actions = config.updates.find((u) => u['package-ecosystem'] === 'github-actions')!

const temporarios: string[] = []
afterAll(() => temporarios.forEach((d) => rmSync(d, { recursive: true, force: true })))

/** Roda o passo "Decidir se o update é seguro" com o JSON dado e devolve o `liberar`. */
function decidir(dependencias: unknown[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'dependabot-regra-'))
  temporarios.push(dir)
  const saida = join(dir, 'output')
  const script = job.steps.find((p) => p.id === 'regra')!.run!
  execFileSync('bash', ['-c', script], {
    env: { ...process.env, DEPENDENCIAS: JSON.stringify(dependencias), GITHUB_OUTPUT: saida },
    stdio: 'pipe',
  })
  return /liberar=(\w+)/.exec(readFileSync(saida, 'utf8'))![1]
}

const dep = (packageEcosystem: string, dependencyType: string, nivel: 'patch' | 'minor' | 'major') => ({
  dependencyName: 'x',
  dependencyType,
  updateType: `version-update:semver-${nivel}`,
  packageEcosystem,
  prevVersion: '1.0.0',
  newVersion: '1.0.1',
})

describe('auto-merge: a regra do que é seguro', () => {
  it.each([
    ['npm dev patch', [dep('npm_and_yarn', 'direct:development', 'patch')], 'sim'],
    ['npm dev minor', [dep('npm_and_yarn', 'direct:development', 'minor')], 'sim'],
    ['npm dev MAJOR', [dep('npm_and_yarn', 'direct:development', 'major')], 'nao'],
    ['npm produção patch', [dep('npm_and_yarn', 'direct:production', 'patch')], 'sim'],
    ['npm produção minor', [dep('npm_and_yarn', 'direct:production', 'minor')], 'nao'],
    ['npm produção MAJOR', [dep('npm_and_yarn', 'direct:production', 'major')], 'nao'],
    ['npm transitiva patch', [dep('npm_and_yarn', 'indirect', 'patch')], 'sim'],
    ['npm transitiva minor', [dep('npm_and_yarn', 'indirect', 'minor')], 'nao'],
    ['actions patch', [dep('github_actions', 'direct:production', 'patch')], 'sim'],
    ['actions minor', [dep('github_actions', 'direct:production', 'minor')], 'sim'],
    ['actions MAJOR', [dep('github_actions', 'direct:production', 'major')], 'nao'],
    ['docker patch', [dep('docker', 'direct:production', 'patch')], 'nao'],
    ['tipo desconhecido', [dep('npm_and_yarn', '', 'patch')], 'nao'],
    ['sem update-type', [{ ...dep('npm_and_yarn', 'direct:development', 'patch'), updateType: null }], 'nao'],
    ['lista vazia', [], 'nao'],
  ])('%s → %s', (_nome, deps, esperado) => {
    expect(decidir(deps)).toBe(esperado)
  })

  it('grupo: UMA dependência fora da regra segura o PR inteiro', () => {
    const dev = dep('npm_and_yarn', 'direct:development', 'minor')
    expect(decidir([dev, dev])).toBe('sim')
    expect(decidir([dev, dep('npm_and_yarn', 'direct:development', 'major')])).toBe('nao')
    expect(
      decidir([dep('npm_and_yarn', 'direct:production', 'patch'), dep('npm_and_yarn', 'direct:production', 'minor')]),
    ).toBe('nao')
  })

  it('o JSON vazio (fetch-metadata sem saída) não libera', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dependabot-regra-'))
    temporarios.push(dir)
    const saida = join(dir, 'output')
    execFileSync('bash', ['-c', job.steps.find((p) => p.id === 'regra')!.run!], {
      env: { ...process.env, DEPENDENCIAS: '', GITHUB_OUTPUT: saida },
      stdio: 'pipe',
    })
    expect(readFileSync(saida, 'utf8')).toContain('liberar=nao')
  })
})

describe('auto-merge: fiação e salvaguardas', () => {
  it('dispara só em pull_request (nunca pull_request_target) e só para o dependabot[bot]', () => {
    expect(Object.keys(workflow.on)).toEqual(['pull_request'])
    expect(textoWorkflow).not.toMatch(/^\s*pull_request_target\s*:/m)
    expect(job.if).toContain("github.actor == 'dependabot[bot]'")
    expect(job.if).toContain("github.event.pull_request.user.login == 'dependabot[bot]'")
  })

  it('permissões mínimas: nada no topo, só contents+pull-requests no job', () => {
    expect(workflow.permissions).toEqual({})
    expect(job.permissions).toEqual({ contents: 'write', 'pull-requests': 'write' })
  })

  it('não faz checkout nem roda código do PR', () => {
    expect(job.steps.some((p) => p.uses?.startsWith('actions/checkout'))).toBe(false)
    expect(textoWorkflow).not.toMatch(/npm (ci|install|run)|npx /)
  })

  it('toda action fixada por SHA de 40 caracteres', () => {
    const usos = job.steps.filter((p) => p.uses).map((p) => p.uses!)
    expect(usos.length).toBeGreaterThan(0)
    for (const u of usos) expect(u).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/)
    expect(usos.some((u) => u.startsWith('dependabot/fetch-metadata@'))).toBe(true)
  })

  it('só LIGA o auto-merge, e só quando a regra libera; sem aprovar e sem --admin', () => {
    const merge = job.steps.find((p) => p.run?.includes('gh pr merge'))!
    expect(merge.if).toBe("steps.regra.outputs.liberar == 'sim'")
    expect(merge.run).toMatch(/gh pr merge --auto --merge "\$PR_URL"/)
    expect(textoWorkflow).not.toMatch(/--admin|gh pr review|--approve/)
  })

  it('a regra rejeita major explicitamente', () => {
    expect(job.steps.find((p) => p.id === 'regra')!.run).toContain('"version-update:semver-major" then false')
  })
})

describe('dependabot.yml: agrupado, semanal e segurando o que quebra', () => {
  it('semanal, dia e hora fixos no fuso de São Paulo', () => {
    for (const u of config.updates) {
      expect(u.schedule).toMatchObject({ interval: 'weekly', day: 'monday', timezone: 'America/Sao_Paulo' })
      expect(u.schedule.time).toMatch(/^\d\d:\d\d$/)
    }
  })

  it('limite baixo de PRs abertos', () => {
    for (const u of config.updates) {
      expect(u['open-pull-requests-limit']).toBeGreaterThan(0)
      expect(u['open-pull-requests-limit']).toBeLessThanOrEqual(3)
    }
  })

  it('npm: grupos de produção e dev só com patch+minor (major fica fora dos grupos)', () => {
    expect(npm.groups?.producao).toEqual({ 'dependency-type': 'production', 'update-types': ['minor', 'patch'] })
    expect(npm.groups?.dev).toEqual({ 'dependency-type': 'development', 'update-types': ['minor', 'patch'] })
  })

  it('github-actions: grupo geral só com patch+minor; o CodeQL vem antes (init e analyze juntos)', () => {
    const nomes = Object.keys(actions.groups ?? {})
    expect(nomes.indexOf('codeql')).toBeLessThan(nomes.indexOf('actions'))
    expect(actions.groups?.actions['update-types']).toEqual(['minor', 'patch'])
  })

  const ignorado = (nome: string) => npm.ignore?.find((i) => i['dependency-name'] === nome)

  it('pglite segurado em 0.5.10 (0.5.16 trava o close() com transação aberta)', () => {
    expect(ignorado('@electric-sql/pglite')?.versions).toEqual(['>=0.5.11'])
    const pacote = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
    }
    expect(pacote.dependencies['@electric-sql/pglite']).toBe('^0.5.10')
  })

  it('runtime de IA segurado junto (onnxruntime-web aninhado reprova tests/ort-uma-copia.test.ts)', () => {
    expect(ignorado('@huggingface/transformers')?.versions).toEqual(['>=4.2.1'])
    // Sem `versions` nem `update-types`: ignora TODAS as versões.
    expect(ignorado('onnxruntime-web')).toEqual({ 'dependency-name': 'onnxruntime-web' })
    expect(ignorado('@ricky0123/vad-web')).toBeDefined()
  })
})
