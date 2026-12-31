// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'

import { EVENTO_DE_ARMAZENS_LIMPOS } from '../src/lib/armazensDoAparelhoDaConta'
import {
  alternarGrifo,
  anotar,
  comoAnotacoes,
  esquecerMarcas,
  guardarMarcasNaSessao,
  TETO_DA_NOTA_DA_FALA,
} from '../src/lib/captura/marcasDaSessao'
import { lerAnotacoes } from '../src/lib/leitura/anotacaoDaFrase'

const daSessao = (id = 's1') => lerAnotacoes(localStorage.getItem(`readingAnnotations:${id}`))

describe('os grifos e as notas da captura', () => {
  beforeEach(() => {
    esquecerMarcas()
    localStorage.clear()
  })

  it('nada vai ao aparelho antes de a sessão ser salva', () => {
    alternarGrifo({ falaId: 'a' })
    anotar({ falaId: 'a' }, 'lembrar')
    expect(localStorage.length).toBe(0)
  })

  it('ao salvar, cada marca aponta para a fala na ordem em que ela foi guardada', () => {
    alternarGrifo({ falaId: 'b' })
    anotar({ falaId: 'a', palavra: 'House,' }, '  casa  ')
    alternarGrifo({ falaId: 'sumiu' })
    guardarMarcasNaSessao('s1', ['a', 'b'])
    expect(daSessao().map((a) => [a.type, a.textIndex, a.wordText, a.content])).toEqual([
      ['highlight', 1, undefined, undefined],
      ['note', 0, 'House,', 'casa'],
    ])
  })

  it('tocar de novo tira o grifo, e a mesma palavra com pontuação é a mesma marca', () => {
    alternarGrifo({ falaId: 'a', palavra: 'House' })
    alternarGrifo({ falaId: 'a', palavra: 'house,' })
    expect(comoAnotacoes(['a'])).toEqual([])
  })

  it('marcar depois de "Salvar e ficar aqui" continua indo para a sessão salva, e desmarcar tira de lá', () => {
    guardarMarcasNaSessao('s1', ['a'])
    alternarGrifo({ falaId: 'a' })
    expect(daSessao()).toHaveLength(1)
    alternarGrifo({ falaId: 'a' })
    expect(daSessao()).toHaveLength(0)
  })

  it('as anotações que a sessão já tinha ficam', () => {
    localStorage.setItem(
      'readingAnnotations:s1',
      JSON.stringify([{ id: 'velha', type: 'frase', tipo: 'vocab', textIndex: 0, createdAt: 1 }]),
    )
    alternarGrifo({ falaId: 'a' })
    guardarMarcasNaSessao('s1', ['a'])
    expect(daSessao().map((a) => a.id)).toEqual(['velha', 'cap-g-a|'])
  })

  it('a conta saiu: a memória é esquecida e nada mais é gravado', () => {
    alternarGrifo({ falaId: 'a' })
    guardarMarcasNaSessao('s1', ['a'])
    localStorage.clear()
    window.dispatchEvent(new Event(EVENTO_DE_ARMAZENS_LIMPOS))
    alternarGrifo({ falaId: 'b' })
    expect(localStorage.length).toBe(0)
  })

  it('a nota tem teto', () => {
    anotar({ falaId: 'a' }, 'x'.repeat(900))
    expect(comoAnotacoes(['a'])[0].content).toHaveLength(TETO_DA_NOTA_DA_FALA)
  })
})
