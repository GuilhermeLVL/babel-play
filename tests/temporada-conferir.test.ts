/**
 * O COMANDO QUE CONFERE UMA TEMPORADA (`scripts/temporada/conferir.ts`): lê a configuração e diz se está pronta. Não escreve em
 * banco nenhum. A T1 e a T2 passam; temporada inexistente e id fora da lista reprovam.
 */
import { describe, expect, it } from 'vitest'

import { conferirTemporada } from '../scripts/temporada/conferir'

describe('conferirTemporada', () => {
  it('a T2 está pronta: 30 dias, trilhas completas, Seeds travadas', () => {
    const r = conferirTemporada('t2')
    expect(r.problemas).toEqual([])
    expect(r.resumo).toEqual({ dias: 30, seedsDaGratis: 570, itensDaGratis: 3, itensDeAssinante: 30 })
  })

  it('a T1 também passa (56 dias, 1.050 Seeds)', () => {
    const r = conferirTemporada('t1')
    expect(r.problemas).toEqual([])
    expect(r.resumo).toMatchObject({ dias: 56, seedsDaGratis: 1050 })
  })

  it('temporada que não existe reprova', () => {
    expect(conferirTemporada('t9').problemas).toEqual(['a temporada t9 não existe em TEMPORADAS'])
  })
})
