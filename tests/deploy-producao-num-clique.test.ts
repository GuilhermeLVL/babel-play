/**
 * PRODUÇÃO NUM DISPARO (`deploy-worker.yml`): o disparo manual confere a CI verde do SHA (escape `forcar` com
 * `motivo` obrigatório), a produção roda o `backup-pg-dump.yml` antes e só publica com os dois verdes. O caminho
 * automático do staging (workflow_call) não confere de novo nem faz backup.
 */
import { readFileSync } from 'node:fs'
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

  it('pergunta à API do Actions pela execução do ci.yml, push na main, do head_sha, com conclusion success', () => {
    expect(passoDaCi.run).toContain('actions/workflows/ci.yml/runs?head_sha=$SHA&event=push&branch=main')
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
