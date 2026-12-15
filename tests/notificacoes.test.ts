// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'

import { avisarTemporadaNova, notificacaoDaRecompensa } from '../src/lib/estado/useNotificacoes'
import {
  _zerarNotificacoes,
  agruparParaExibir,
  arrumar,
  arrumarNotificacoes,
  diaLocal,
  jaNotificado,
  limparNotificacoes,
  marcarLida,
  marcarTodasLidas,
  MAXIMO,
  naoLidas,
  type Notificacao,
  notificacoes,
  notificar,
  quando,
  retirar,
} from '../src/lib/notificacoes'

const base = { tipo: 'revisao' as const, icone: 'target' as const, detalhe: 'd', ir: 'study' }

describe('central de notificações', () => {
  beforeEach(() => _zerarNotificacoes())

  it('registra, conta as não lidas e persiste no navegador', () => {
    notificar({ ...base, chave: 'a', titulo: 'A' })
    notificar({ ...base, chave: 'b', titulo: 'B' })
    expect(notificacoes().map((n) => n.titulo)).toEqual(['B', 'A'])
    expect(naoLidas()).toBe(2)
    expect(JSON.parse(localStorage.getItem('babel.notificacoes')!)).toHaveLength(2)
  })

  it('o mesmo fato não vira duas notificações; texto novo atualiza e volta a ser não lida', () => {
    notificar({ ...base, chave: 'rev:hoje', titulo: '3 palavras' })
    const id = notificacoes()[0].id
    marcarLida(id)
    notificar({ ...base, chave: 'rev:hoje', titulo: '3 palavras' })
    expect(notificacoes()).toHaveLength(1)
    expect(naoLidas()).toBe(0)
    notificar({ ...base, chave: 'rev:hoje', titulo: '5 palavras' })
    expect(notificacoes()).toHaveLength(1)
    expect(notificacoes()[0]).toMatchObject({ id, titulo: '5 palavras', lida: false })
  })

  it('marcar todas como lidas zera a contagem', () => {
    notificar({ ...base, chave: 'a', titulo: 'A' })
    notificar({ ...base, chave: 'b', titulo: 'B' })
    marcarTodasLidas()
    expect(naoLidas()).toBe(0)
  })

  it('diz quando aconteceu como o protótipo (agora, hoje, ontem, data)', () => {
    const agora = new Date(2026, 8, 24, 20, 0).getTime()
    expect(quando(agora - 10_000, agora)).toBe('agora')
    expect(quando(agora - 5 * 3_600_000, agora)).toBe('hoje')
    expect(quando(agora - 24 * 3_600_000, agora)).toBe('ontem')
    expect(quando(new Date(2026, 8, 20).getTime(), agora)).toBe('20/09')
  })

  it('cada recompensa entregue vira o fato certo, sem inventar nada', () => {
    const c = notificacaoDaRecompensa({
      tipo: 'conquista',
      id: 'x',
      nome: 'Primeira captura',
      seeds: 25,
      xp: 30,
    })
    expect(c).toMatchObject({
      chave: 'recompensa:conquista:x',
      titulo: 'Conquista: Primeira captura',
      detalhe: '+25 Seeds e +30 XP.',
    })
    const n = notificacaoDaRecompensa({ tipo: 'nivel', nivel: 3, itens: [] })
    expect(n.titulo).toBe('Você subiu para o nível 3')
  })

  /* SPEC 10.2: "temporada nova" no sino, UMA vez por temporada, quando ela começa — sem contagem
     regressiva (serve igual para o perfil protegido). */
  it('temporada nova: avisa uma vez quando começa, e nunca antes', () => {
    expect(avisarTemporadaNova(new Date('2026-09-27T12:00:00-03:00'))).toBe(false)
    expect(notificacoes()).toHaveLength(0)

    expect(avisarTemporadaNova(new Date('2026-10-01T09:00:00-03:00'))).toBe(true)
    const [n] = notificacoes()
    expect(n).toMatchObject({ chave: 'temporada:t1', ir: 'loja', dado: { aba: 'temporada' } })
    expect(n.titulo).toMatch(/Temporada 1/)
    expect(`${n.titulo} ${n.detalhe}`).not.toMatch(/termina em|faltam|dias/)

    // Lida, não volta; outro dia da mesma temporada também não recria.
    marcarLida(n.id)
    expect(avisarTemporadaNova(new Date('2026-10-12T09:00:00-03:00'))).toBe(false)
    expect(notificacoes()).toHaveLength(1)
    expect(naoLidas()).toBe(0)
  })
})

describe('central enxuta: vence, limpa, agrupa', () => {
  beforeEach(() => _zerarNotificacoes())
  const DIA = 86_400_000
  const agora = new Date(2026, 11, 15, 12, 0).getTime()
  const n = (o: Partial<Notificacao>): Notificacao => ({
    id: o.chave ?? 'x',
    chave: 'x',
    tipo: 'revisao',
    icone: 'target',
    tom: '',
    titulo: 'T',
    detalhe: 'd',
    em: agora,
    ir: 'study',
    lida: false,
    ...o,
  })

  it('aviso de dia passado vence; o de hoje fica', () => {
    const r = arrumar(
      [
        n({ chave: 'revisao:2026-12-15' }),
        n({ chave: 'revisao:2026-12-14' }),
        n({ chave: 'ofensiva:2026-12-10' }),
        n({ chave: 'missao:2026-12-14' }),
      ],
      agora,
    )
    expect(r.filter((x) => !x.apagada).map((x) => x.chave)).toEqual(['revisao:2026-12-15'])
  })

  it('lida com mais de 7 dias e qualquer uma com mais de 30 saem; a lápide fica até 120 dias', () => {
    const r = arrumar(
      [
        n({ chave: 'a', lida: true, em: agora - 8 * DIA }),
        n({ chave: 'b', lida: false, em: agora - 8 * DIA }),
        n({ chave: 'c', lida: false, em: agora - 31 * DIA }),
        n({ chave: 'd', apagada: true, em: agora - 121 * DIA }),
      ],
      agora,
    )
    expect(r.filter((x) => !x.apagada).map((x) => x.chave)).toEqual(['b'])
    expect(r.filter((x) => x.apagada).map((x) => x.chave)).toEqual(['a', 'c'])
  })

  it(`no máximo ${MAXIMO} no sino`, () => {
    for (let i = 0; i < MAXIMO + 5; i++) notificar({ ...base, chave: `k${i}`, titulo: `T${i}` })
    expect(notificacoes()).toHaveLength(MAXIMO)
    expect(notificacoes()[0].titulo).toBe(`T${MAXIMO + 4}`)
  })

  it('limpar esvazia o sino e o mesmo fato não volta', () => {
    notificar({ ...base, chave: 'temporada:t2', titulo: 'Temporada' })
    notificar({ ...base, chave: 'a', titulo: 'A' })
    limparNotificacoes()
    expect(notificacoes()).toEqual([])
    expect(naoLidas()).toBe(0)
    expect(jaNotificado('temporada:t2')).toBe(true)
    notificar({ ...base, chave: 'a', titulo: 'A' })
    expect(notificacoes()).toEqual([])
  })

  it('atualização silenciosa não reacende a lida nem ressuscita a limpa', () => {
    notificar({ ...base, chave: 'rev', titulo: '5 palavras' })
    marcarLida(notificacoes()[0].id)
    notificar({ ...base, chave: 'rev', titulo: '3 palavras', silenciosa: true })
    expect(notificacoes()[0]).toMatchObject({ titulo: '3 palavras', lida: true })
    limparNotificacoes()
    notificar({ ...base, chave: 'rev', titulo: '1 palavra', silenciosa: true })
    expect(notificacoes()).toEqual([])
  })

  it('retirar tira o fato que deixou de valer', () => {
    notificar({ ...base, chave: 'rev', titulo: 'A' })
    retirar('rev')
    expect(notificacoes()).toEqual([])
    expect(jaNotificado('rev')).toBe(false)
  })

  it('a faxina roda sozinha quando o dia vira', () => {
    notificar({ ...base, chave: `revisao:${diaLocal()}`, titulo: 'A' })
    expect(notificacoes()).toHaveLength(1)
    arrumarNotificacoes(Date.now() + DIA)
    expect(notificacoes()).toEqual([])
  })

  it('recompensas do mesmo dia viram uma linha; marcar a linha marca todas', () => {
    const premio = { tipo: 'conquista' as const, icone: 'award' as const, detalhe: '+5', ir: 'loja' }
    notificar({ ...premio, chave: 'recompensa:a', titulo: 'Conquista: A' })
    notificar({ ...premio, chave: 'recompensa:b', titulo: 'Conquista: B' })
    notificar({ ...premio, chave: 'recompensa:c', titulo: 'Conquista: C' })
    notificar({ ...base, chave: 'revisao:x', titulo: 'Rev' })
    const linhas = agruparParaExibir(notificacoes())
    expect(linhas.map((l) => l.titulo)).toEqual(['Rev', '3 recompensas novas'])
    expect(linhas[1].detalhe).toBe('Conquista: C · Conquista: B e mais 1.')
    expect(naoLidas(linhas)).toBe(2)
    marcarLida(linhas[1].ids)
    expect(naoLidas()).toBe(1)
  })

  it('uma recompensa sozinha continua como está', () => {
    notificar({
      tipo: 'conquista',
      icone: 'award',
      detalhe: '+5',
      ir: 'loja',
      chave: 'recompensa:a',
      titulo: 'Conquista: A',
    })
    expect(agruparParaExibir(notificacoes())[0]).toMatchObject({ titulo: 'Conquista: A' })
  })
})
