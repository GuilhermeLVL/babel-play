// @vitest-environment jsdom
/**
 * A TABELA MOMENTO × OFERTA × TESTE DOS ANÚNCIOS (openspec `anuncios-no-gratis-fechamento`, tarefa 1.4; `economia-de-uso`, fase 2;
 * decisões assumidas de 29/11/2026 em `docs/backlog/decisoes-assumidas-2026-11-29.md`). Cada linha parte do pedido que PODE (adulto
 * com idade conferida, Grátis, conta de 10 dias, consentimento, fim de rodada) e muda UMA coisa. Espelha `docs/anuncios-momento-oferta-teste.md`.
 */
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import {
  type MotivoDoAnuncio,
  PAUSAS_NATURAIS,
  type PedidoDeAnuncio,
  podeMostrar,
  REGRAS_DE_PAUSA_DOS_ANUNCIOS,
} from '../src/core/anuncios/politicaDeAnuncio'
import { CONTADOR_VAZIO, saldoDoAoVivo } from '../src/core/economia/minutosAoVivo'
import { MINUTOS_AO_VIVO } from '../src/core/planos'
import { _reiniciarPausas, useRevisaoEmCurso, useVoltouAoInicio } from '../src/lib/anuncios/pausas'

const DIA = 86_400_000
const AGORA = 1_800_000_000_000
const MIN = 60_000

const pedido = (p: Partial<PedidoDeAnuncio> = {}): PedidoDeAnuncio => ({
  espaco: 'fim-bloco',
  formato: 'nativo',
  flagLigada: true,
  semAnuncios: false,
  emTeste: false,
  perfilProtegido: false,
  noHeadset: false,
  semRede: false,
  edicaoEstatica: false,
  tela: { capturaAtiva: false, interpreteAberto: false, rodadaEmAndamento: false, revisaoEmAndamento: false },
  contaCriadaEm: AGORA - 10 * DIA,
  consentimento: true,
  ultimoIntersticialEm: null,
  agora: AGORA,
  comunsHoje: 0,
  ultimoComumEm: null,
  pausa: 'fim_de_rodada',
  flagPremiadoMinutosLigada: true,
  ...p,
})
const premiado = (p: Partial<PedidoDeAnuncio> = {}) =>
  pedido({ espaco: 'minutos-20', formato: 'premiado', pausa: null, ...p })

describe('os MOMENTOS em que o anúncio comum pode aparecer', () => {
  it.each([
    ['fim de rodada (bloco nativo)', { espaco: 'fim-bloco', pausa: 'fim_de_rodada' }],
    [
      'fim de rodada (intersticial entre rodadas)',
      { espaco: 'intersticial', formato: 'intersticial', pausa: 'fim_de_rodada' },
    ],
    ['fim da revisão', { espaco: 'fim-bloco', pausa: 'fim_da_revisao' }],
    ['volta ao Início', { espaco: 'inicio-nativo', pausa: 'volta_ao_inicio' }],
  ] as Array<[string, Partial<PedidoDeAnuncio>]>)('%s: pode', (_n, p) => {
    expect(podeMostrar(pedido(p))).toEqual({ pode: true, motivo: 'pode' })
  })

  it('as três pausas são as das decisões, e nenhuma outra', () => {
    expect([...PAUSAS_NATURAIS]).toEqual(['fim_de_rodada', 'fim_da_revisao', 'volta_ao_inicio'])
  })

  it.each([
    ['sem pausa nenhuma (Estatísticas, Biblioteca, Loja, Jogar…)', { espaco: 'estat-faixa', pausa: null }],
    ['pausa que não existe', { pausa: 'meio_da_aula' }],
    ['pausa ausente', { pausa: undefined }],
  ] as Array<[string, Partial<PedidoDeAnuncio>]>)('%s: nega `fora_de_pausa`', (_n, p) => {
    expect(podeMostrar(pedido(p))).toEqual({ pode: false, motivo: 'fora_de_pausa' })
  })

  it('o intervalo entre comuns é de 10 min, em qualquer tela', () => {
    expect(REGRAS_DE_PAUSA_DOS_ANUNCIOS.intervaloEntreComunsMs).toBe(10 * MIN)
    expect(podeMostrar(pedido({ ultimoComumEm: AGORA - 9 * MIN - 59_000 }))).toEqual({
      pode: false,
      motivo: 'intervalo_entre_comuns',
    })
    expect(podeMostrar(pedido({ ultimoComumEm: AGORA - 10 * MIN })).pode).toBe(true)
    expect(podeMostrar(pedido({ ultimoComumEm: null })).pode).toBe(true)
  })

  it('o intervalo vale para o intersticial também (mais restritivo que os 5 min dele)', () => {
    const i = pedido({ espaco: 'intersticial', formato: 'intersticial' })
    expect(podeMostrar({ ...i, ultimoComumEm: AGORA - 6 * MIN, ultimoIntersticialEm: AGORA - 6 * MIN }).motivo).toBe(
      'intervalo_entre_comuns',
    )
  })

  it('até 2 comuns por dia', () => {
    expect(podeMostrar(pedido({ comunsHoje: 1 })).pode).toBe(true)
    expect(podeMostrar(pedido({ comunsHoje: 2 })).motivo).toBe('teto_de_comuns')
  })
})

describe('NUNCA: tela ocupada, quem não vê anúncio e os primeiros dias', () => {
  const TABELA: Array<[string, Partial<PedidoDeAnuncio>, MotivoDoAnuncio]> = [
    [
      'durante a legenda (captura ativa)',
      { tela: { capturaAtiva: true, interpreteAberto: false, rodadaEmAndamento: false } },
      'captura_ativa',
    ],
    [
      'durante o intérprete',
      { tela: { capturaAtiva: false, interpreteAberto: true, rodadaEmAndamento: false } },
      'interprete_aberto',
    ],
    [
      'no meio de uma rodada',
      { tela: { capturaAtiva: false, interpreteAberto: false, rodadaEmAndamento: true } },
      'rodada_em_andamento',
    ],
    [
      'no meio da revisão',
      { tela: { capturaAtiva: false, interpreteAberto: false, rodadaEmAndamento: false, revisaoEmAndamento: true } },
      'revisao_em_andamento',
    ],
    ['menor, idade não conferida ou sem conta (perfil protegido)', { perfilProtegido: true }, 'perfil_protegido'],
    ['assinante (plano sem anúncios)', { semAnuncios: true }, 'sem_anuncios_no_plano'],
    ['no teste do plano pago', { emTeste: true }, 'em_teste'],
    ['nos 3 primeiros dias da conta', { contaCriadaEm: AGORA - 3 * DIA + 1 }, 'conta_nova'],
    ['conta de idade desconhecida', { contaCriadaEm: null }, 'conta_nova'],
    ['sem consentimento', { consentimento: false }, 'sem_consentimento'],
    ['flag `anuncios` desligada', { flagLigada: false }, 'flag_desligada'],
  ]
  it.each(TABELA)('%s', (_n, p, motivo) => {
    expect(podeMostrar(pedido(p))).toEqual({ pode: false, motivo })
    /* O premiado, que é escolha, também não fura a tela ocupada, o perfil protegido, o plano, a conta nova nem o consentimento. */
    if (motivo !== 'flag_desligada') expect(podeMostrar(premiado(p)).pode).toBe(false)
  })

  it('o premiado `minutos-20` de um adulto pode sem pausa e sem intervalo (é escolha), mas só com a flag dele', () => {
    expect(podeMostrar(premiado({ ultimoComumEm: AGORA - MIN })).pode).toBe(true)
    expect(podeMostrar(premiado({ flagPremiadoMinutosLigada: false }))).toEqual({
      pode: false,
      motivo: 'flag_desligada',
    })
    expect(podeMostrar(premiado({ comunsHoje: 2 })).pode).toBe(true)
  })
})

describe('o minuto do premiado soma ao teto do dia, por fora dos ganhos por estudo', () => {
  const base = { ...CONTADOR_VAZIO, dia: '2026-11-29', ganhosDia: '2026-11-29' }
  it('180 + premiado (até 3 × 20), e só no dia a que o saldo se refere; perfil protegido nunca', () => {
    expect(saldoDoAoVivo({ ...base, premiadoMin: 40 }, { semTeto: false, protegido: false }).tetoMin).toBe(220)
    expect(saldoDoAoVivo({ ...base, premiadoMin: 999 }, { semTeto: false, protegido: false }).tetoMin).toBe(
      180 + MINUTOS_AO_VIVO.premiado.min * MINUTOS_AO_VIVO.premiado.vezesDia,
    )
    expect(
      saldoDoAoVivo({ ...base, ganhosMin: 60, premiadoMin: 60 }, { semTeto: false, protegido: false }).tetoMin,
    ).toBe(300)
    expect(
      saldoDoAoVivo({ ...base, ganhosDia: '2026-11-28', premiadoMin: 40 }, { semTeto: false, protegido: false })
        .tetoMin,
    ).toBe(180)
    expect(saldoDoAoVivo({ ...base, premiadoMin: 40 }, { semTeto: false, protegido: true }).tetoMin).toBe(180)
  })
})

describe('o que o app marca para a política', () => {
  beforeEach(() => {
    document.body.removeAttribute('data-revisao-ativa')
    _reiniciarPausas()
  })

  it('revisão em curso marca o body e, ao sair, tira a marca e avisa o fim (`babel:rodada-fechou`)', () => {
    let avisos = 0
    const ouvir = () => (avisos += 1)
    window.addEventListener('babel:rodada-fechou', ouvir)
    const { unmount } = renderHook(() => useRevisaoEmCurso())
    expect(document.body.hasAttribute('data-revisao-ativa')).toBe(true)
    unmount()
    expect(document.body.hasAttribute('data-revisao-ativa')).toBe(false)
    expect(avisos).toBe(1)
    window.removeEventListener('babel:rodada-fechou', ouvir)
  })

  it('a primeira abertura do Início não é "volta"; depois de sair e entrar de novo, é', () => {
    const a = renderHook(() => useVoltouAoInicio())
    expect(a.result.current).toBe(false)
    a.unmount()
    const b = renderHook(() => useVoltouAoInicio())
    expect(b.result.current).toBe(true)
  })
})
