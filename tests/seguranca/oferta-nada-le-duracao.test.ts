/**
 * NADA LÊ DURAÇÃO (Decreto 12.880/2026, art. 9º; openspec `economia-de-uso`, "Nenhum ganho por tempo"): a oferta única da v5 depende
 * só de RESULTADO (rodada com 80% ou mais, ou sessão salva com volume de palavras), nunca de duração, tempo de tela ou presença.
 * Esta varredura falha se alguém trocar a regra por um relógio.
 */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { capturaFoiBoa, rodadaFoiBoa } from '../../src/core/ofertaUnica'

/** O arquivo sem comentários nem strings (o que sobra é o que o código LÊ). */
function codigoDe(caminho: string): string {
  return readFileSync(caminho, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''")
}

const LE_DURACAO = /durac|duration|durationMs|durationStr|tempoDeTela|presenc|minutosDeCaptura|dias?DePresenca/i

describe('a sessão boa não lê duração', () => {
  it('o módulo da oferta única não menciona duração, tempo de tela nem presença', () => {
    expect(codigoDe('src/core/ofertaUnica.ts')).not.toMatch(LE_DURACAO)
  })

  it('a rodada boa é só acerto (a duração da rodada não entra)', () => {
    const itens = Array.from({ length: 10 }, () => ({ correct: true, ms: 1 }))
    const lentos = Array.from({ length: 10 }, () => ({ correct: true, ms: 9_999_999 }))
    expect(rodadaFoiBoa(itens)).toBe(true)
    expect(rodadaFoiBoa(lentos)).toBe(true)
  })

  it('a captura boa é só contagem de palavras', () => {
    expect(capturaFoiBoa(1_000)).toBe(true)
    expect(capturaFoiBoa(0)).toBe(false)
    expect(capturaFoiBoa.length).toBe(1)
  })

  it('o que o app envia ao evento é só o booleano `sessaoBoa`', () => {
    for (const arquivo of ['src/components/views/Play.tsx', 'src/App.tsx']) {
      const trechos = readFileSync(arquivo, 'utf8').match(/dispararOferta\('fim_de_sessao'[^)]*\)/g) ?? []
      expect(trechos.length, arquivo).toBeGreaterThan(0)
      for (const t of trechos) expect(t, arquivo).not.toMatch(LE_DURACAO)
    }
  })
})
