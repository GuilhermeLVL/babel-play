// @vitest-environment node
/**
 * REGRA ESTÁTICA DA MEDIÇÃO DE USO (openspec `economia-de-uso`, `design.md` "Regra de publicação da medição"): nenhuma rota publica
 * agregado de janela de tamanho livre. Duas janelas livres e vizinhas, subtraídas, isolam um dia, e um dia isolado desfaz a
 * supressão de grupos pequenos. Por isso:
 *   1. só `server/lib/medicaoDeUso.ts` lê as contagens (`medicaoDeUsoRepo.celulas`/`gastos`), e ele só lê os dias de UM bloco
 *      (`diasDoBloco`), depois de conferir que o bloco fechou (`blocoFechado`);
 *   2. a leitura publicável do core recebe um BLOCO, não `de`/`ate`, e não devolve detalhe por dia;
 *   3. nenhuma rota repassa `dias`, `de` ou `ate` da query para a medição.
 * Quem precisar de outra janela muda a regra no `design.md` primeiro, e este teste junto.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const c = join(dir, n)
    return statSync(c).isDirectory() ? arquivos(c) : n.endsWith('.ts') ? [c] : []
  })
}

const LIB = join('server', 'lib', 'medicaoDeUso.ts')
const REPO = join('server', 'db', 'repositories', 'medicaoDeUso.ts')

describe('a medição só publica blocos fixos', () => {
  it('só o lib da medição lê as contagens agregadas', () => {
    const leitores = arquivos('server').filter(
      (f) => f !== REPO && /medicaoDeUsoRepo\.(celulas|gastos)\(/.test(readFileSync(f, 'utf8')),
    )
    expect(leitores).toEqual([LIB])
  })

  it('o lib lê só os dias de um bloco fechado', () => {
    const fonte = readFileSync(LIB, 'utf8')
    expect(fonte).toMatch(/blocoFechado\(indice, hoje\)/)
    expect(fonte).toMatch(/const \{ de, ate \} = diasDoBloco\(indice\)/)
    expect(fonte).not.toMatch(/\bdias\s*[:=]/) // nenhum parâmetro de tamanho de janela
  })

  it('a leitura publicável do core recebe um bloco e não tem detalhe por dia', () => {
    const fonte = readFileSync('src/core/economia/medicaoDeUso.ts', 'utf8')
    const entrada = fonte.slice(fonte.indexOf('export function agregadoPublicavel('))
    expect(entrada.slice(0, entrada.indexOf('}):'))).toMatch(/bloco: number/)
    expect(entrada.slice(0, entrada.indexOf('}):'))).not.toMatch(/\b(de|ate|dias):/)
    const tipo = fonte.slice(fonte.indexOf('export interface AgregadoPublicavel'))
    expect(tipo.slice(0, tipo.indexOf('\n}'))).not.toMatch(/\bdias\b/)
  })

  it('nenhuma rota repassa dias, de ou ate da query para a medição', () => {
    for (const f of arquivos(join('server', 'routes'))) {
      const fonte = readFileSync(f, 'utf8')
      if (!fonte.includes('lerAgregadoDaMedicao')) continue
      const trecho = fonte.slice(fonte.indexOf("'/medicao-de-uso'"))
      const handler = trecho.slice(0, trecho.indexOf('\n})'))
      expect(handler, f).not.toMatch(/req\.query\.(dias|de|ate)\b/)
      expect(handler, f).toMatch(/k !== 'bloco'/) // todo outro parâmetro é recusado
    }
  })
})
