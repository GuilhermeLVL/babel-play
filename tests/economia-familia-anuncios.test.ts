// @vitest-environment jsdom
/**
 * ECONOMIA DE USO — Família (2.10) e anúncios da Fase 2 (3.2, 3.3), as regras PURAS e o contador do aparelho.
 *
 * 1. Família: 5 pessoas contando o responsável, teto 0 a 120 min (padrão 30), semana fechada, resumo só de números.
 * 2. Comuns: o terceiro anúncio comum do dia é negado; o premiado não conta; as regras de tela e dos 3 dias valem.
 * 3. `minutos-20`: só com `premiado_minutos`; +20 min, 3 por dia; `nuvem-30` fora dos ativos.
 * 4. O contador de comuns é por conta e por dia local.
 * 5. VARREDURA: nada lê duração de uso como condição de ganho (Decreto 12.880/2026, art. 9º).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { beforeEach, describe, expect, it } from 'vitest'

import { type PedidoDeAnuncio, podeMostrar } from '../src/core/anuncios/politicaDeAnuncio'
import {
  ESPACO_DOS_MINUTOS,
  ESPACOS_PREMIADOS_ATIVOS,
  minutosGanhosNoDia,
  recompensaDoPremiado,
} from '../src/core/anuncios/premiado'
import {
  cabeMaisUmMenor,
  MAX_MENORES_NA_FAMILIA,
  montarResumoDoMenor,
  nuvemDeHoje,
  semanaFechadaAte,
  tetoDeNuvemEmSegundos,
  tetoDeNuvemValido,
  vagasNaFamilia,
} from '../src/core/familia/familia'
import { FAMILIA, LIMITE_DE_COMUNS_POR_DIA, MINUTOS_AO_VIVO } from '../src/core/planos'
import { comunsDoDia, diaLocalDe, reservarComum } from '../src/lib/anuncios/comunsDoDia'
import { _reiniciarIdentidade, definirDonoDaConta, definirIdentidade } from '../src/lib/identidade'

describe('Família: as regras do grupo', () => {
  it('5 pessoas contando o responsável: 4 menores; a quinta vaga não existe', () => {
    expect(FAMILIA.maxPessoas).toBe(5)
    expect(MAX_MENORES_NA_FAMILIA).toBe(4)
    expect([0, 3].map(cabeMaisUmMenor)).toEqual([true, true])
    expect(cabeMaisUmMenor(4)).toBe(false)
    expect(vagasNaFamilia(1)).toBe(3)
    expect(vagasNaFamilia(9)).toBe(0)
  })

  it('o teto é inteiro de 0 a 120; o padrão é 30 min', () => {
    expect(FAMILIA.tetoPadraoMin).toBe(30)
    for (const ok of [0, 1, 30, 120]) expect(tetoDeNuvemValido(ok), String(ok)).toBe(true)
    for (const ruim of [-1, 121, 1.5, NaN, '30', null, undefined])
      expect(tetoDeNuvemValido(ruim), String(ruim)).toBe(false)
    expect(tetoDeNuvemEmSegundos(30)).toBe(1800)
  })

  it('o que a nuvem de hoje ainda deixa', () => {
    expect(nuvemDeHoje(30, 0)).toEqual({ usadoMin: 0, restanteMin: 30, esgotado: false })
    expect(nuvemDeHoje(30, 1799)).toMatchObject({ restanteMin: 0, esgotado: false })
    expect(nuvemDeHoje(30, 1800)).toMatchObject({ usadoMin: 30, esgotado: true })
    expect(nuvemDeHoje(0, 0).esgotado).toBe(true)
  })
})

describe('Família: o resumo semanal é só de números', () => {
  it('a semana fechada vai de segunda a domingo e, na segunda, é a que acabou ontem', () => {
    // 2026-11-30 é segunda-feira; a semana fechada é 23 a 29 de novembro.
    expect(semanaFechadaAte('2026-11-30')).toEqual({ de: '2026-11-23', ate: '2026-11-29' })
    // No domingo, a semana corrente ainda não fechou: vale a anterior.
    expect(semanaFechadaAte('2026-11-29')).toEqual({ de: '2026-11-16', ate: '2026-11-22' })
    expect(semanaFechadaAte('2026-12-02')).toEqual({ de: '2026-11-23', ate: '2026-11-29' })
  })

  it('soma só a semana, limita cada contador e IGNORA qualquer campo extra', () => {
    const semana = { de: '2026-11-23', ate: '2026-11-29' }
    const dias = [
      { dia: '2026-11-23', aoVivoMin: 60, revisoes: 20, metas: 1 },
      { dia: '2026-11-29', aoVivoMin: 30, revisoes: 5, metas: 1 },
      { dia: '2026-11-22', aoVivoMin: 999, revisoes: 999, metas: 3 },
      { dia: '2026-11-30', aoVivoMin: 999, revisoes: 999, metas: 3 },
      // Um dado a mais (texto) que alguém gravasse por engano nunca chega ao resumo.
      { dia: '2026-11-24', aoVivoMin: 99999, revisoes: 1, metas: 0, transcricao: 'segredo' } as never,
    ]
    const r = montarResumoDoMenor({ menorId: 'm1', nome: 'Ana' }, dias, semana)
    expect(r).toEqual({
      menorId: 'm1',
      nome: 'Ana',
      aoVivoMin: 60 + 30 + 1440,
      revisoes: 26,
      metasDoDia: 2,
      diasComRelato: 3,
    })
    expect(JSON.stringify(r)).not.toContain('segredo')
    expect(Object.keys(r).sort()).toEqual(['aoVivoMin', 'diasComRelato', 'menorId', 'metasDoDia', 'nome', 'revisoes'])
  })
})

const DIA = 86_400_000
const AGORA = 1_800_000_000_000
const pedido = (p: Partial<PedidoDeAnuncio> = {}): PedidoDeAnuncio => ({
  espaco: 'inicio-nativo',
  formato: 'nativo',
  flagLigada: true,
  semAnuncios: false,
  emTeste: false,
  perfilProtegido: false,
  noHeadset: false,
  semRede: false,
  edicaoEstatica: false,
  tela: { capturaAtiva: false, interpreteAberto: false, rodadaEmAndamento: false },
  contaCriadaEm: AGORA - 10 * DIA,
  consentimento: true,
  ultimoIntersticialEm: null,
  agora: AGORA,
  pausa: 'fim_de_rodada',
  ...p,
})

describe('anúncios comuns: no máximo 2 por dia por pessoa', () => {
  it('o primeiro e o segundo podem; o terceiro é negado (nativo e intersticial)', () => {
    expect(LIMITE_DE_COMUNS_POR_DIA).toBe(2)
    expect(podeMostrar(pedido({ comunsHoje: 0 })).pode).toBe(true)
    expect(podeMostrar(pedido({ comunsHoje: 1 })).pode).toBe(true)
    expect(podeMostrar(pedido({ comunsHoje: 2 }))).toEqual({ pode: false, motivo: 'teto_de_comuns' })
    expect(podeMostrar(pedido({ espaco: 'intersticial', formato: 'intersticial', comunsHoje: 2 }))).toEqual({
      pode: false,
      motivo: 'teto_de_comuns',
    })
  })

  it('sem a contagem no pedido, nada muda (o pedido antigo continua valendo)', () => {
    expect(podeMostrar(pedido()).pode).toBe(true)
  })

  it('o premiado não conta como comum', () => {
    const p = pedido({ espaco: 'fim-premiado', formato: 'premiado', comunsHoje: 5 })
    expect(podeMostrar(p).pode).toBe(true)
  })

  it('nada durante a legenda, o intérprete ou a rodada, nem nos 3 primeiros dias, mesmo com vaga no teto', () => {
    const tela = { capturaAtiva: false, interpreteAberto: false, rodadaEmAndamento: false }
    expect(podeMostrar(pedido({ comunsHoje: 0, tela: { ...tela, capturaAtiva: true } })).motivo).toBe('captura_ativa')
    expect(podeMostrar(pedido({ comunsHoje: 0, tela: { ...tela, interpreteAberto: true } })).motivo).toBe(
      'interprete_aberto',
    )
    expect(podeMostrar(pedido({ comunsHoje: 0, tela: { ...tela, rodadaEmAndamento: true } })).motivo).toBe(
      'rodada_em_andamento',
    )
    expect(podeMostrar(pedido({ comunsHoje: 0, contaCriadaEm: AGORA - 2 * DIA })).motivo).toBe('conta_nova')
    expect(podeMostrar(pedido({ comunsHoje: 0, contaCriadaEm: AGORA - 3 * DIA + 1 })).motivo).toBe('conta_nova')
    // Também o premiado `minutos-20`: a pessoa escolher não fura a tela ocupada.
    const m = pedido({ espaco: 'minutos-20', formato: 'premiado', flagPremiadoMinutosLigada: true })
    expect(podeMostrar(m).pode).toBe(true)
    expect(podeMostrar({ ...m, tela: { ...tela, capturaAtiva: true } }).motivo).toBe('captura_ativa')
    expect(podeMostrar({ ...m, contaCriadaEm: AGORA - DIA }).motivo).toBe('conta_nova')
  })

  it('perfil protegido não vê premiado (inclusive o `minutos-20`)', () => {
    const m = pedido({
      espaco: 'minutos-20',
      formato: 'premiado',
      flagPremiadoMinutosLigada: true,
      perfilProtegido: true,
    })
    expect(podeMostrar(m).motivo).toBe('perfil_protegido')
  })
})

describe('o espaço premiado `minutos-20`', () => {
  const m = (p: Partial<PedidoDeAnuncio> = {}) =>
    pedido({ espaco: 'minutos-20', formato: 'premiado', flagPremiadoMinutosLigada: true, ...p })

  it('só existe com a flag `premiado_minutos`', () => {
    expect(podeMostrar(m()).pode).toBe(true)
    expect(podeMostrar(m({ flagPremiadoMinutosLigada: false })).motivo).toBe('flag_desligada')
    expect(podeMostrar(m({ flagPremiadoMinutosLigada: undefined })).motivo).toBe('flag_desligada')
    // O espaço nunca é nativo.
    expect(podeMostrar(m({ formato: 'nativo' })).motivo).toBe('formato_nao_cabe')
  })

  it('rende +20 min de Ao vivo no aparelho, até 3 por dia; nunca nuvem', () => {
    expect(MINUTOS_AO_VIVO.premiado).toEqual({ min: 20, vezesDia: 3 })
    expect(recompensaDoPremiado(ESPACO_DOS_MINUTOS, AGORA)).toEqual({ tipo: 'minutos', minutos: 20 })
    expect([0, 1, 2, 3, 4, 9].map(minutosGanhosNoDia)).toEqual([0, 20, 40, 60, 60, 60])
    expect(minutosGanhosNoDia(-2)).toBe(0)
  })

  it('o `nuvem-30` fica fora dos espaços ativos, e o `minutos-20` só entra pela flag (não pela lista fixa)', () => {
    expect(ESPACOS_PREMIADOS_ATIVOS).not.toContain('nuvem-30')
    expect(ESPACOS_PREMIADOS_ATIVOS).not.toContain('minutos-20')
  })
})

describe('o contador de comuns do dia, por conta, no aparelho', () => {
  beforeEach(() => {
    localStorage.clear()
    _reiniciarIdentidade()
    definirIdentidade('conta')
  })

  it('reserva duas vagas por dia local; a terceira é recusada e nada sobe', () => {
    definirDonoDaConta('conta-A')
    const t = new Date(2026, 10, 28, 10, 0, 0).getTime()
    expect(comunsDoDia(t)).toBe(0)
    expect(reservarComum(t)).toBe(true)
    expect(reservarComum(t)).toBe(true)
    expect(reservarComum(t)).toBe(false)
    expect(comunsDoDia(t)).toBe(2)
  })

  it('vira à meia-noite local', () => {
    definirDonoDaConta('conta-A')
    const noite = new Date(2026, 10, 28, 23, 59, 0).getTime()
    reservarComum(noite)
    reservarComum(noite)
    expect(reservarComum(noite)).toBe(false)
    const manha = new Date(2026, 10, 29, 0, 1, 0).getTime()
    expect(diaLocalDe(manha)).toBe('2026-11-29')
    expect(comunsDoDia(manha)).toBe(0)
    expect(reservarComum(manha)).toBe(true)
  })

  it('a conta B não herda a contagem da conta A', () => {
    const t = new Date(2026, 10, 28, 10, 0, 0).getTime()
    definirDonoDaConta('conta-A')
    reservarComum(t)
    reservarComum(t)
    definirDonoDaConta('conta-B')
    expect(comunsDoDia(t)).toBe(0)
    expect(reservarComum(t)).toBe(true)
  })
})

describe('varredura: nada lê duração de uso como condição de ganho (Decreto 12.880/2026, art. 9º)', () => {
  const ARQUIVOS = [
    'src/core/anuncios/premiado.ts',
    'src/core/familia/familia.ts',
    'src/lib/anuncios/comunsDoDia.ts',
    'server/lib/familia.ts',
    'server/lib/familiaTeto.ts',
  ]
  const PROIBIDO = /duracaoMs|tempoDeUso|minutosDeCaptura|diasDePresenca|tempoDeTela|tempoNaTela/

  it.each(ARQUIVOS)('%s não lê duração, tempo de captura nem presença', (arquivo) => {
    const fonte = readFileSync(resolve(__dirname, '..', arquivo), 'utf8')
    // Só o código: os comentários explicam a regra e podem citá-la.
    const codigo = fonte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(codigo).not.toMatch(PROIBIDO)
  })
})
