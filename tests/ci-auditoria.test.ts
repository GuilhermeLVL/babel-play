/**
 * A auditoria de dependências e o Trivy fora do caminho dos PRs que não mexem em dependência
 * (15/12/2026). O `mudancas` do ci.yml decide `deps`; aqui o TRECHO DE SHELL dele roda de verdade
 * contra repositórios git de mentira (a regra mora no shell, e é ele que precisa estar certo), e o
 * resto confere a fiação: quem lê o `deps`, e a vigília diária que cobre a `main`.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import yaml from 'js-yaml'
import { afterAll, describe, expect, it } from 'vitest'

type Passo = {
  id?: string
  name?: string
  uses?: string
  if?: string
  run?: string
  env?: Record<string, string>
  with?: Record<string, string>
}
type Job = { needs?: string | string[]; if?: string; outputs?: Record<string, string>; steps: Passo[] }
type Workflow = { on: Record<string, unknown>; permissions?: Record<string, string>; jobs: Record<string, Job> }

const RAIZ = join(__dirname, '..')
const ler = (nome: string) => readFileSync(join(RAIZ, '.github/workflows', nome), 'utf8')
const ci = yaml.load(ler('ci.yml')) as Workflow
const agendadaTexto = ler('auditoria-agendada.yml')
const agendada = yaml.load(agendadaTexto) as Workflow

const filtro = ci.jobs.mudancas.steps.find((p) => p.id === 'filtro')!.run!
const temporarios: string[] = []
afterAll(() => temporarios.forEach((d) => rmSync(d, { recursive: true, force: true })))

/** Roda o passo "Classificar a mudança" num PR cujo diff contra a base são exatamente `arquivos`. */
function classificar(arquivos: string[], ref = 'refs/pull/1/merge'): Record<string, string> {
  const dir = mkdtempSync(join(tmpdir(), 'ci-deps-'))
  temporarios.push(dir)
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
      cwd: dir,
      stdio: 'pipe',
    })
  git('init', '-q')
  writeFileSync(join(dir, 'base.txt'), 'base\n')
  git('add', '.')
  git('commit', '-qm', 'base')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  for (const a of arquivos) {
    mkdirSync(dirname(join(dir, a)), { recursive: true })
    writeFileSync(join(dir, a), 'mudou\n')
  }
  git('add', '.')
  git('commit', '-qm', 'pr')
  const saida = join(dir, '.saida'),
    resumo = join(dir, '.resumo')
  // O shell padrão de um `run:` no Actions é `bash -e -o pipefail`.
  execFileSync('bash', ['-e', '-o', 'pipefail', '-c', filtro], {
    cwd: dir,
    stdio: 'pipe',
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      GITHUB_REF: ref,
      GITHUB_EVENT_NAME: 'pull_request',
      GITHUB_REPOSITORY: 'dono/repo',
      BASE_PR: 'main',
      RAMO: 'ramo',
      GH_TOKEN: '',
      GITHUB_OUTPUT: saida,
      GITHUB_STEP_SUMMARY: resumo,
    },
  })
  return Object.fromEntries(
    readFileSync(saida, 'utf8')
      .trim()
      .split('\n')
      .map((l) => l.split('=') as [string, string]),
  )
}

describe('mudancas.deps — quando a auditoria e o Trivy podem reprovar', () => {
  it('só código: não reprova (relatório)', () => {
    expect(classificar(['src/core/planos.ts', 'server/routes/x.ts'])).toEqual({
      e2e: 'true',
      pesados: 'true',
      deps: 'false',
    })
  })

  it('só documentação: não reprova', () => {
    expect(classificar(['docs/deploy.md', 'README.md']).deps).toBe('false')
  })

  it.each([
    'package-lock.json',
    'package.json',
    'Dockerfile',
    '.dockerignore',
    '.trivyignore',
    'scripts/audit-gate.mjs',
    '.github/workflows/ci.yml',
  ])('%s (sozinho ou com código) reprova', (arquivo) => {
    expect(classificar([arquivo]).deps).toBe('true')
    expect(classificar(['src/x.ts', arquivo]).deps).toBe('true')
  })

  it('o nome só PARECIDO não conta (âncoras do padrão)', () => {
    expect(classificar(['docs/package.json', 'src/Dockerfile.md', 'scripts/audit-gate.mjs.bak']).deps).toBe('false')
  })

  it('na main é sempre "reprova"', () => {
    expect(classificar(['src/x.ts'], 'refs/heads/main')).toEqual({ e2e: 'true', pesados: 'true', deps: 'true' })
  })

  it('o job publica a saída', () => {
    expect(ci.jobs.mudancas.outputs?.deps).toBe('${{ steps.filtro.outputs.deps }}')
  })
})

describe('ci.yml — quem lê o deps', () => {
  it('estatico espera o mudancas, mas roda mesmo com ele vermelho', () => {
    expect(ci.jobs.estatico.needs).toBe('mudancas')
    expect(ci.jobs.estatico.if).toBe('${{ !cancelled() }}')
  })

  it('a auditoria só deixa de reprovar com deps explicitamente false (vazio reprova)', () => {
    const passo = ci.jobs.estatico.steps.find((p) => p.name === 'Auditoria de dependências')!
    expect(passo.env?.REPROVA).toBe("${{ needs.mudancas.outputs.deps != 'false' }}")
    expect(passo.run).toContain('npm run audit:gate')
    expect(passo.run).toContain('GITHUB_STEP_SUMMARY')
    expect(passo.run).toMatch(/if \[ "\$REPROVA" = "true" \]; then exit "\$r"; fi/)
  })

  it('o Trivy da imagem só sai com 0 quando deps é false', () => {
    expect(ci.jobs.imagem.needs).toEqual(['mudancas', 'imagem-construir'])
    const trivy = ci.jobs.imagem.steps.find((p) => p.name?.startsWith('Trivy — vulnerabilidades'))!
    expect(trivy.with?.['exit-code']).toBe("${{ needs.mudancas.outputs.deps == 'false' && '0' || '1' }}")
    expect(trivy.with?.['ignore-unfixed']).toBe(true)
  })
})

describe('auditoria-agendada.yml — a vigília diária da main', () => {
  const job = agendada.jobs.auditar
  const trivyDoCi = ci.jobs.imagem.steps.find((p) => p.name?.startsWith('Trivy — vulnerabilidades'))!

  it('roda todo dia e sob demanda, na main', () => {
    expect(Object.keys(agendada.on).sort()).toEqual(['schedule', 'workflow_dispatch'])
    expect((agendada.on.schedule as { cron: string }[])[0].cron).toMatch(/^\d+ \d+ \* \* \*$/)
    expect(job.steps[0].with?.ref).toBe('main')
  })

  it('só GITHUB_TOKEN, com o mínimo de permissão', () => {
    expect(agendada.permissions).toEqual({ contents: 'read', issues: 'write' })
    expect(agendadaTexto).not.toMatch(/secrets\./)
  })

  it('roda os mesmos portões do ci.yml (mesma action e binário do Trivy)', () => {
    expect(job.steps.find((p) => p.id === 'audit')?.run).toContain('npm run audit:gate')
    const trivy = job.steps.find((p) => p.id === 'trivy')!
    expect(trivy.uses).toBe(trivyDoCi.uses)
    expect(trivy.with?.version).toBe(trivyDoCi.with?.version)
    expect(trivy.with?.severity).toBe('HIGH,CRITICAL')
  })

  it('abre ou atualiza UMA issue com o rótulo seguranca, e só fecha com os dois verdes', () => {
    const passo = job.steps.find((p) => p.name === 'Abrir, atualizar ou fechar a issue')!
    expect(passo.if).toBe('always()')
    expect(passo.run).toContain('gh issue list --label seguranca --state open')
    expect(passo.run).toContain('gh issue edit "$existente"')
    expect(passo.run).toContain('--label seguranca')
    expect(passo.run).toMatch(/"\$AUDIT" = "success" \] && \[ "\$TRIVY" = "success"/)
  })
})
