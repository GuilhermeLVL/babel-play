/**
 * CI NO TOPO DA MAIN (`ci-no-topo-da-main.yml`): o merge do Dependabot (GITHUB_TOKEN) não gera `push`, e o topo da
 * `main` ficava sem CI — o staging automático só publica o topo com CI verde. O vigia dispara o ci.yml por
 * `workflow_dispatch` quando o topo não tem execução nenhuma há 10 min. Aqui: a forma do YAML e o script de verdade
 * com um `gh` falso.
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const ler = (nome: string) => readFileSync(join(RAIZ, '.github/workflows', nome), 'utf8')

type Passo = { name?: string; run?: string; env?: Record<string, string> }
type Workflow = {
  on: Record<string, unknown>
  permissions: Record<string, string>
  jobs: Record<string, { permissions?: Record<string, string>; steps: Passo[] }>
}

const vigia = yaml.load(ler('ci-no-topo-da-main.yml')) as Workflow
const ci = yaml.load(ler('ci.yml')) as Workflow
const passo = vigia.jobs.vigiar!.steps.find((p) => p.name === 'O topo da main tem CI?')!

describe('ci-no-topo-da-main.yml', () => {
  it('roda agendado (e à mão), com o mínimo de permissão', () => {
    expect(Object.keys(vigia.on).sort()).toEqual(['schedule', 'workflow_dispatch'])
    expect(vigia.permissions).toEqual({ contents: 'read' })
    expect(vigia.jobs.vigiar!.permissions).toEqual({ contents: 'read', actions: 'write' })
    expect(passo.env!.GH_TOKEN).toBe('${{ github.token }}')
  })

  it('o ci.yml aceita o disparo manual', () => {
    expect(Object.keys(ci.on)).toContain('workflow_dispatch')
  })
})

const temJq = spawnSync('jq', ['--version']).status === 0
describe.skipIf(!temJq)('ci-no-topo-da-main.yml: o passo, executado', () => {
  const SHA = 'b'.repeat(40)
  const rodar = (idadeEmSegundos: number, eventos: string[]) => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-no-topo-'))
    const gh = join(dir, 'gh')
    /* Responde `commits/main` e a lista de execuções; registra as chamadas. */
    writeFileSync(
      gh,
      `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "${dir}/chamadas"
[ "$1" = workflow ] && exit 0
e=""; url="$2"; while [ $# -gt 0 ]; do [ "$1" = --jq ] && { e="$2"; shift; }; shift; done
case "$url" in
  */commits/main) printf '%s' "$COMMIT" | jq -r "$e" ;;
  *) printf '%s' "$EXECUCOES" | jq -r "$e" ;;
esac
`,
    )
    chmodSync(gh, 0o755)
    const script = join(dir, 'passo.sh')
    writeFileSync(script, passo.run!)
    const data = new Date(Date.now() - idadeEmSegundos * 1000).toISOString().replace(/\.\d+Z$/, 'Z')
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], {
      encoding: 'utf8',
      env: {
        PATH: `${dir}:${process.env.PATH}`,
        GITHUB_REPOSITORY: 'dono/repo',
        COMMIT: JSON.stringify({ sha: SHA, commit: { committer: { date: data } } }),
        EXECUCOES: JSON.stringify({ workflow_runs: eventos.map((event) => ({ event })) }),
      },
    })
    let chamadas = ''
    try {
      chamadas = readFileSync(join(dir, 'chamadas'), 'utf8')
    } catch {
      /* nenhuma chamada */
    }
    return { status: r.status, saida: r.stdout + r.stderr, chamadas }
  }
  const disparou = (chamadas: string) => chamadas.includes('workflow run ci.yml')

  it('topo sem CI há mais de 10 min: dispara o ci.yml na main', () => {
    const r = rodar(3600, [])
    expect(r.status).toBe(0)
    expect(r.chamadas).toContain(`head_sha=${SHA}&branch=main`)
    expect(r.chamadas).toContain('workflow run ci.yml --repo dono/repo --ref main')
  })

  it('topo com execução de push ou de disparo manual: não dispara', () => {
    expect(disparou(rodar(3600, ['push']).chamadas)).toBe(false)
    expect(disparou(rodar(3600, ['workflow_dispatch']).chamadas)).toBe(false)
  })

  it('só CI de PR do mesmo SHA não conta: dispara', () => {
    expect(disparou(rodar(3600, ['pull_request']).chamadas)).toBe(true)
  })

  it('commit novo (< 10 min): espera o push criar a execução', () => {
    const r = rodar(60, [])
    expect(r.status).toBe(0)
    expect(disparou(r.chamadas)).toBe(false)
  })
})
