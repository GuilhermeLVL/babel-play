/**
 * PRODUÇÃO NUM DISPARO (`deploy-worker.yml`): o disparo manual confere a CI verde do SHA (escape `forcar` com
 * `motivo` obrigatório), a produção roda o `backup-pg-dump.yml` antes e só publica com os dois verdes. O caminho
 * automático do staging (workflow_call) não confere de novo nem faz backup.
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const ler = (nome: string) => readFileSync(join(RAIZ, '.github/workflows', nome), 'utf8')

type Passo = { name?: string; uses?: string; run?: string; env?: Record<string, string>; with?: Record<string, string> }
type Job = {
  if?: string
  needs?: string | string[]
  uses?: string
  secrets?: unknown
  permissions?: Record<string, string>
  outputs?: Record<string, string>
  steps?: Passo[]
}
type Workflow = {
  on: Record<string, { inputs?: Record<string, Record<string, unknown>> } | null>
  jobs: Record<string, Job>
}

const deploy = yaml.load(ler('deploy-worker.yml')) as Workflow
const backup = yaml.load(ler('backup-pg-dump.yml')) as Workflow
const auto = yaml.load(ler('deploy-staging-automatico.yml')) as Workflow
const conferir = deploy.jobs['conferir-ci']!
const passoDaCi = conferir.steps!.find((p) => p.name === 'CI verde deste SHA na main?')!
const passoDoMotivo = conferir.steps!.find((p) => p.name === 'Escape de emergência tem motivo?')!

describe('deploy-worker.yml: backup antes da produção', () => {
  it('o backup-pg-dump.yml aceita ser chamado, sem perder a agenda nem o disparo manual', () => {
    expect(Object.keys(backup.on)).toEqual(['schedule', 'workflow_dispatch', 'workflow_call'])
  })

  it('o job backup chama o workflow do backup só na produção manual, com os secrets do repositório', () => {
    const job = deploy.jobs.backup!
    expect(job.uses).toBe('./.github/workflows/backup-pg-dump.yml')
    expect(job.secrets).toBe('inherit')
    expect((job as { with?: Record<string, unknown> }).with).toEqual({ antes_do_deploy: true })
    expect(job.needs).toBe('conferir-ci')
    expect(job.if).toBe("${{ github.event_name == 'workflow_dispatch' && inputs.ambiente == 'production' }}")
  })

  it('publicar espera o backup e, na produção, só segue com ele verde', () => {
    const publicar = deploy.jobs.publicar!
    expect(publicar.needs).toEqual(['conferir-ci', 'backup'])
    expect(publicar.if).toContain('!cancelled()')
    expect(publicar.if).toContain("(inputs.ambiente != 'production' || needs.backup.result == 'success')")
    /* A trava de sempre continua: fora do disparo manual, só staging. */
    expect(publicar.if).toContain("(github.event_name == 'workflow_dispatch' || inputs.ambiente == 'staging')")
  })
})

describe('backup-pg-dump.yml chamado pelo deploy', () => {
  const texto = ler('backup-pg-dump.yml')

  it('grava numa chave única em diario/ (nunca sobrescreve o do dia nem o semanal/)', () => {
    expect(backup.on.workflow_call!.inputs!.antes_do_deploy).toMatchObject({ type: 'boolean', default: false })
    expect(texto).toContain(
      'if [ "$ANTES_DO_DEPLOY" = "true" ]; then chave="diario/$dia-deploy-$(date -u +%H%M%S).dump"; fi',
    )
    expect(texto).toContain('ANTES_DO_DEPLOY: ${{ inputs.antes_do_deploy }}')
  })

  it('o backup do deploy tem grupo de concorrência próprio (a fila do cron não o cancela)', () => {
    const conc = (backup as unknown as { concurrency: { group: string } }).concurrency
    expect(conc.group).toBe("backup-pg-dump${{ inputs.antes_do_deploy && format('-deploy-{0}', github.run_id) || '' }}")
  })
})

describe('deploy-worker.yml: CI verde do SHA', () => {
  it('confere em todo disparo manual (staging e produção) e publica o SHA conferido', () => {
    expect(conferir.if).toBe("${{ github.event_name == 'workflow_dispatch' }}")
    expect(conferir.permissions).toEqual({ contents: 'read', actions: 'read' })
    expect(deploy.jobs.publicar!.if).toContain(
      "(github.event_name != 'workflow_dispatch' || needs.conferir-ci.result == 'success')",
    )
    const checkout = deploy.jobs.publicar!.steps!.find((p) => p.uses?.startsWith('actions/checkout@'))!
    expect(checkout.with!.ref).toBe('${{ needs.conferir-ci.outputs.sha || inputs.ref }}')
    expect(conferir.outputs!.sha).toBe('${{ steps.sha.outputs.sha }}')
  })

  it('pergunta à API do Actions pela execução do ci.yml (push ou disparo manual) na main, do head_sha, com conclusion success', () => {
    expect(passoDaCi.run).toContain('actions/workflows/ci.yml/runs?head_sha=$SHA&branch=main')
    expect(passoDaCi.run).toContain('select(.event == "push" or .event == "workflow_dispatch")')
    expect(passoDaCi.run).toContain('select(.conclusion == "success")')
    expect(passoDaCi.run).toMatch(/::error::.*não está verde/)
    expect(passoDaCi.run).toMatch(/::error::.*não tem execução da CI/)
    expect(passoDaCi.env!.GH_TOKEN).toBe('${{ github.token }}')
  })

  it('o caminho automático (staging) não confere de novo: o chamador dá a permissão e nada mais', () => {
    expect(auto.jobs.publicar!.permissions).toEqual({ contents: 'read', actions: 'read' })
  })
})

describe('deploy-worker.yml: escape forcar + motivo', () => {
  const inputs = deploy.on.workflow_dispatch!.inputs!

  it('forcar é booleano, desligado por padrão; motivo é texto', () => {
    expect(inputs.forcar).toMatchObject({ type: 'boolean', default: false })
    expect(inputs.motivo).toMatchObject({ default: '' })
    /* Não existe forcar na chamada automática. */
    expect(Object.keys(deploy.on.workflow_call!.inputs!)).toEqual(['ambiente', 'ref'])
  })

  it('forcar sem motivo reprova antes de baixar o código', () => {
    expect(conferir.steps![0]).toBe(passoDoMotivo)
    expect(passoDoMotivo.run).toContain('[ "$FORCAR" = "true" ] && [ -z "${MOTIVO//[[:space:]]/}" ]')
    expect(passoDoMotivo.run).toContain('exit 1')
  })

  it('forcar pula só a conferência e deixa o aviso, com o motivo, no resumo do run', () => {
    const run = passoDaCi.run!
    const ramo = run.slice(run.indexOf('if [ "$FORCAR" = "true" ]'), run.indexOf('execucoes='))
    expect(ramo).toContain('$GITHUB_STEP_SUMMARY')
    expect(ramo).toContain('[!WARNING]')
    expect(ramo).toContain('"$MOTIVO"')
    expect(ramo).toContain('exit 0')
    /* O backup e o publicar não olham o forcar: a produção forçada ainda faz backup. */
    expect(deploy.jobs.backup!.if).not.toContain('forcar')
    expect(deploy.jobs.publicar!.if).not.toContain('forcar')
  })

  it('os inputs entram no shell por env, nunca interpolados no run', () => {
    for (const passo of conferir.steps!) expect(passo.run ?? '').not.toMatch(/\$\{\{\s*inputs\./)
    expect(passoDaCi.env!.MOTIVO).toBe('${{ inputs.motivo }}')
  })
})

/* O script do passo, rodado de verdade com um `gh` falso que responde a lista de execuções do ci.yml. */
const temJq = spawnSync('jq', ['--version']).status === 0
describe.skipIf(!temJq)('deploy-worker.yml: o passo da CI, executado', () => {
  const SHA = 'a'.repeat(40)
  const rodar = (execucoes: object[] | null, extra: Record<string, string> = {}) => {
    const dir = mkdtempSync(join(tmpdir(), 'conferir-ci-'))
    const gh = join(dir, 'gh')
    writeFileSync(
      gh,
      `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "${dir}/chamadas"
e=""; while [ $# -gt 0 ]; do [ "$1" = --jq ] && { e="$2"; shift; }; shift; done
printf '%s' "$RESPOSTA" | jq -c "$e"
`,
    )
    chmodSync(gh, 0o755)
    const script = join(dir, 'passo.sh')
    writeFileSync(script, passoDaCi.run!)
    const resumo = join(dir, 'resumo.md')
    writeFileSync(resumo, '')
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], {
      encoding: 'utf8',
      env: {
        PATH: `${dir}:${process.env.PATH}`,
        RESPOSTA: JSON.stringify({ workflow_runs: execucoes ?? [] }),
        GITHUB_REPOSITORY: 'dono/repo',
        GITHUB_STEP_SUMMARY: resumo,
        GITHUB_ACTOR: 'dono',
        SHA,
        FORCAR: 'false',
        MOTIVO: '',
        AMBIENTE: 'production',
        ...extra,
      },
    })
    const chamadas = (() => {
      try {
        return readFileSync(join(dir, 'chamadas'), 'utf8')
      } catch {
        return ''
      }
    })()
    return { status: r.status, saida: r.stdout + r.stderr, resumo: readFileSync(resumo, 'utf8'), chamadas }
  }
  const exec = (conclusion: string | null, status = 'completed', event = 'push') => ({
    event,
    status,
    conclusion,
    html_url: `u-${conclusion}`,
  })

  it('verde: passa, e pergunta pelo SHA certo', () => {
    const r = rodar([exec('failure'), exec('success')])
    expect(r.status).toBe(0)
    expect(r.saida).toContain('u-success')
    expect(r.chamadas).toContain(`head_sha=${SHA}&branch=main`)
  })

  it('o disparo manual da CI na main (merge do Dependabot, sem push) conta como verde', () => {
    const r = rodar([exec('success', 'completed', 'workflow_dispatch')])
    expect(r.status).toBe(0)
    expect(r.saida).toContain('u-success')
  })

  it('CI de PR do mesmo SHA não conta', () => {
    const r = rodar([exec('success', 'completed', 'pull_request')])
    expect(r.status).toBe(1)
    expect(r.saida).toContain('não tem execução da CI')
  })

  it('sem execução: reprova', () => {
    const r = rodar([])
    expect(r.status).toBe(1)
    expect(r.saida).toContain('não tem execução da CI')
  })

  it('vermelha ou ainda rodando: reprova dizendo o estado', () => {
    expect(rodar([exec('failure')]).saida).toContain('completed/failure')
    const r = rodar([exec(null, 'in_progress')])
    expect(r.status).toBe(1)
    expect(r.saida).toContain('in_progress/-')
  })

  it('forcar: não consulta a API, passa e deixa o motivo no resumo (anotação numa linha só)', () => {
    const r = rodar([exec('failure')], { FORCAR: 'true', MOTIVO: 'CVE nova\n::stop-commands::x' })
    expect(r.status).toBe(0)
    expect(r.chamadas).toBe('')
    expect(r.resumo).toContain('[!WARNING]')
    expect(r.resumo).toContain('CVE nova')
    expect(r.saida).not.toMatch(/^::stop-commands::/m)
  })
})
