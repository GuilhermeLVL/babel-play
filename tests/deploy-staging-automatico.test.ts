/**
 * STAGING AUTOMÁTICO (`deploy-staging-automatico.yml`): CI verde de um `push` na `main` publica aquele SHA no staging,
 * reaproveitando o job do `deploy-worker.yml`. A produção nunca entra por esse caminho: o chamador passa `staging`
 * literal e o job chamado recusa outro ambiente fora de um workflow_dispatch.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const ler = (nome: string) => readFileSync(join(RAIZ, '.github/workflows', nome), 'utf8')

type Job = {
  if?: string
  needs?: string
  uses?: string
  with?: Record<string, string>
  secrets?: unknown
  environment?: string
  concurrency?: { group: string; 'cancel-in-progress': boolean }
  steps?: { name?: string; run?: string; env?: Record<string, string> }[]
}
type Workflow = {
  name: string
  on: Record<string, Record<string, unknown>>
  permissions: Record<string, string>
  concurrency?: { group: string; 'cancel-in-progress': boolean }
  jobs: Record<string, Job>
}

const textoAuto = ler('deploy-staging-automatico.yml')
const auto = yaml.load(textoAuto) as Workflow
const deploy = yaml.load(ler('deploy-worker.yml')) as Workflow
const nomeDaCi = (yaml.load(ler('ci.yml')) as Workflow).name

describe('deploy-staging-automatico.yml', () => {
  it('dispara só quando a CI da main termina', () => {
    expect(Object.keys(auto.on)).toEqual(['workflow_run'])
    expect(auto.on.workflow_run).toEqual({ workflows: [nomeDaCi], types: ['completed'], branches: ['main'] })
    expect(auto.permissions).toEqual({ contents: 'read' })
  })

  it('exige CI verde, evento push (ou o disparo do ci-no-topo-da-main) na main deste repositório e o interruptor ligado', () => {
    const cond = auto.jobs.conferir!.if!
    expect(cond).toContain("(vars.DEPLOY_STAGING_AUTOMATICO || '1') != '0'")
    expect(cond).toContain("github.event.workflow_run.conclusion == 'success'")
    expect(cond).toContain(
      "(github.event.workflow_run.event == 'push' || github.event.workflow_run.event == 'workflow_dispatch')",
    )
    expect(cond).not.toContain('pull_request')
    expect(cond).toContain("github.event.workflow_run.head_branch == 'main'")
    expect(cond).toContain('github.event.workflow_run.head_repository.full_name == github.repository')
  })

  it('só publica se o SHA ainda for o topo da main, e um automático por vez', () => {
    const passo = auto.jobs.conferir!.steps!.find((p) => p.name === 'O SHA ainda é o topo da main?')!
    expect(passo.env!.SHA).toBe('${{ github.event.workflow_run.head_sha }}')
    expect(passo.run).toContain('commits/main')
    expect(auto.jobs.publicar!.needs).toBe('conferir')
    expect(auto.jobs.publicar!.if).toBe("${{ needs.conferir.outputs.topo == 'true' }}")
    expect(auto.concurrency).toEqual({ group: 'deploy-staging-automatico', 'cancel-in-progress': false })
    /* Mesmo nome do grupo do job chamado = impasse (o chamador segura o grupo que o chamado espera). */
    expect(auto.concurrency!.group).not.toBe(deploy.jobs.publicar!.concurrency!.group)
  })

  it('reaproveita o deploy-worker.yml só com staging (produção nunca, nem por expressão)', () => {
    const publicar = auto.jobs.publicar!
    expect(publicar.uses).toBe('./.github/workflows/deploy-worker.yml')
    expect(publicar.with).toEqual({ ambiente: 'staging', ref: '${{ github.event.workflow_run.head_sha }}' })
    expect(textoAuto).not.toMatch(/ambiente:\s*\$\{\{/)
    /* Nenhum job do automático toca a produção nem pede Environment próprio. */
    for (const [nome, job] of Object.entries(auto.jobs)) expect(job.environment, nome).toBeUndefined()
    expect(textoAuto.replace(/^\s*#.*$/gm, '')).not.toMatch(/production/)
  })
})

describe('deploy-worker.yml (manual e chamado)', () => {
  it('continua manual para staging e produção, e aceita a chamada do automático', () => {
    const manual = deploy.on.workflow_dispatch as { inputs: Record<string, { options?: string[] }> }
    expect(manual.inputs.ambiente!.options).toEqual(['staging', 'production'])
    /* `forcar`/`motivo`: o escape da conferência de CI (tests/deploy-producao-num-clique.test.ts). */
    expect(Object.keys(manual.inputs)).toEqual(['ambiente', 'ref', 'forcar', 'motivo'])
    const chamada = deploy.on.workflow_call as { inputs: Record<string, unknown> }
    expect(Object.keys(chamada.inputs)).toEqual(['ambiente', 'ref'])
    expect(deploy.jobs.publicar!.environment).toBe('${{ inputs.ambiente }}')
  })

  it('fora de um workflow_dispatch, o job só roda com staging (a produção automática é impossível)', () => {
    expect(deploy.jobs.publicar!.if).toContain(
      "(github.event_name == 'workflow_dispatch' || inputs.ambiente == 'staging')",
    )
  })

  it('um deploy por ambiente de cada vez, sem cancelar o que está no meio', () => {
    expect(deploy.jobs.publicar!.concurrency).toEqual({
      group: 'deploy-worker-${{ inputs.ambiente }}',
      'cancel-in-progress': false,
    })
  })
})
