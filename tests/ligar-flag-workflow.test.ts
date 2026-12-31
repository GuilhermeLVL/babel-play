/**
 * O workflow que liga um visual pelo GitHub: lista FECHADA de flags de desenho e das que rodam só no aparelho (nada de venda, anúncio ou IA de nuvem), só pela
 * `main`, com o Environment, e o comando casa com a CLI de operação.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

import {
  FLAG_CENA_VIVA,
  FLAG_LEGENDA_ANTECIPADA,
  FLAG_LIVRO_EM_HISTORIA,
  FLAG_TRADUTOR_MULTILINGUE,
  FLAG_VISUAL_SINAL,
} from '../src/core/planos'

const RAIZ = join(__dirname, '..')
const wf = yaml.load(readFileSync(join(RAIZ, '.github/workflows/ligar-flag.yml'), 'utf8')) as {
  on: Record<string, { inputs: Record<string, { type: string; options: string[]; default: string }> }>
  permissions: Record<string, string>
  jobs: { flag: { if: string; environment: string; steps: { run?: string; env?: Record<string, string> }[] } }
}

describe('ligar-flag.yml', () => {
  const { ambiente, chave, acao } = wf.on.workflow_dispatch!.inputs

  it('só dispara à mão, com o staging como padrão, e só pela main', () => {
    expect(Object.keys(wf.on)).toEqual(['workflow_dispatch'])
    expect(ambiente!.default).toBe('staging')
    expect(wf.jobs.flag.if).toContain("github.ref == 'refs/heads/main'")
    expect(wf.jobs.flag.environment).toContain('inputs.ambiente')
    expect(wf.permissions).toEqual({ contents: 'read' })
  })

  it('a lista é fechada: desenho e o que roda só no aparelho', () => {
    expect(chave!.type).toBe('choice')
    expect(chave!.options).toEqual([
      FLAG_VISUAL_SINAL,
      FLAG_LIVRO_EM_HISTORIA,
      FLAG_CENA_VIVA,
      FLAG_LEGENDA_ANTECIPADA,
      FLAG_TRADUTOR_MULTILINGUE,
    ])
    expect(acao!.options).toEqual(['ligar', 'desligar'])
  })

  it('usa a CLI de operação, e o que vem do formulário entra por variável (nunca no meio do script)', () => {
    const passo = wf.jobs.flag.steps.find((p) => p.run?.includes('flags "$ACAO" "$CHAVE"'))!
    expect(existsSync(join(RAIZ, 'server/operacao/cli.ts'))).toBe(true)
    expect(passo.run).not.toContain('${{')
    expect(passo.env?.DATABASE_URL).toBe('${{ secrets.DATABASE_URL_MIGRACAO }}')
  })
})
