/**
 * A LEITURA DE "VOCÊ" PARA A CHAMADA (`interprete-conversa-virtual` 3.3 e 3.4): com a saída escolhida, a fala sai SÓ nela;
 * "ouvir também aqui" nasce desligado; sem voz roteável não há leitura (a conversa segue só com legenda); e qualquer falha da
 * saída (`setSinkId` recusado, dispositivo que some, áudio que não toca) volta a leitura ao aparelho sem travar nada.
 */
import { describe, expect, it, vi } from 'vitest'

import { criarLeituraParaChamada, type OpcoesDaLeitura } from '../src/lib/voz/leituraParaChamada'
import type { MotivoDaQueda, SaidaParaChamada } from '../src/lib/voz/saidaParaChamada'
import type { ReprodutorDaVoz, VozDaNuvem } from '../src/lib/voz/vozDaNuvem'

/** Uma saída falsa: registra o que tocou e deixa o teste derrubá-la. */
function saidaFalsa(o: { escolheOk?: boolean; tocaOk?: boolean; aoCair: (m: MotivoDaQueda) => void }) {
  const tocados: ArrayBuffer[] = []
  const saida: SaidaParaChamada = {
    suportada: () => true,
    dispositivo: () => 'cabo',
    escolher: vi.fn(async () => {
      if (o.escolheOk === false) {
        o.aoCair('falhou')
        return false
      }
      return true
    }),
    tocarTom: vi.fn(async () => true),
    tocarPcm: vi.fn(async () => true),
    tocarBytes: vi.fn(async (b: ArrayBuffer) => {
      if (o.tocaOk === false) {
        o.aoCair('falhou')
        return false
      }
      tocados.push(b)
      return true
    }),
    parar: vi.fn(),
    aoMudarAsSaidas: vi.fn(),
    encerrar: vi.fn(async () => {}),
  }
  return { saida, tocados }
}

/**
 * Uma voz falsa que faz o que a da nuvem faz com o `tocador`: sintetiza um áudio, toca, e, se não tocar, RECUA para a voz do
 * aparelho (a reserva dela), que aqui é o `reserva` registrado.
 */
function vozFalsa(reserva: string[]) {
  let tocadorDaVoz: ((a: Blob) => ReprodutorDaVoz) | null = null
  const criarVoz: NonNullable<OpcoesDaLeitura['criarVoz']> = (tocador) => {
    tocadorDaVoz = tocador
    const voz: VozDaNuvem = {
      speak(texto) {
        const r = tocadorDaVoz!(new Blob([texto]))
        r.aoTerminar(() => {})
        r.aoFalhar(() => reserva.push(`recuo:${texto}`))
        void r.tocar().catch(() => reserva.push(`recuo:${texto}`))
      },
      cancel() {},
      isSpeaking: () => false,
      motorDaUltimaFala: () => 'voz-da-nuvem',
    }
    return voz
  }
  return criarVoz
}

const esperar = () => new Promise((r) => setTimeout(r, 20))

function montar(extra: Partial<OpcoesDaLeitura> & { escolheOk?: boolean; tocaOk?: boolean } = {}) {
  const noAparelho: string[] = []
  const quedas: MotivoDaQueda[] = []
  const reserva: string[] = []
  let saidaCriada: ReturnType<typeof saidaFalsa> | null = null
  const leitura = criarLeituraParaChamada({
    deviceId: 'cabo',
    vozNaturalDisponivel: true,
    lerNoAparelho: (i) => noAparelho.push(i.texto),
    aoCair: (m) => quedas.push(m),
    criarSaida: ({ aoCair }) => {
      saidaCriada = saidaFalsa({ escolheOk: extra.escolheOk, tocaOk: extra.tocaOk, aoCair })
      return saidaCriada.saida
    },
    criarVoz: vozFalsa(reserva),
    ...extra,
  })
  return { leitura, noAparelho, quedas, reserva, saida: () => saidaCriada! }
}

const FALA = { id: 'mic-1', texto: 'Where is the station?', lang: 'en-US' }

describe('com a saída escolhida, a fala sai só nela (3.3)', () => {
  it('toca na saída da chamada e NÃO no aparelho; "ouvir também aqui" nasce desligado', async () => {
    const { leitura, noAparelho, saida, quedas } = montar()
    expect(leitura.ler(FALA)).toBe('chamada')
    await esperar()
    expect(saida().saida.escolher).toHaveBeenCalledWith('cabo')
    expect(saida().tocados).toHaveLength(1)
    expect(noAparelho).toEqual([])
    expect(quedas).toEqual([])
    expect(leitura.naChamada()).toBe(true)
  })

  it('"ouvir também aqui" ligado: também lê no aparelho', async () => {
    const { leitura, noAparelho, saida } = montar({ ouvirAqui: () => true })
    leitura.ler(FALA)
    await esperar()
    expect(saida().tocados).toHaveLength(1)
    expect(noAparelho).toEqual([FALA.texto])
  })

  it('parar corta o que toca na chamada', async () => {
    const { leitura, saida } = montar()
    leitura.ler(FALA)
    await esperar()
    leitura.parar()
    expect(saida().saida.parar).toHaveBeenCalled()
  })
})

describe('sem voz roteável, a conversa segue só com legenda', () => {
  it('a voz do aparelho não vai à chamada: não lê em lugar nenhum e diz `sem-voz`', async () => {
    const { leitura, noAparelho, saida } = montar({ vozNaturalDisponivel: false })
    expect(leitura.ler(FALA)).toBe('sem-voz')
    await esperar()
    expect(noAparelho).toEqual([])
    expect(saida().saida.escolher).not.toHaveBeenCalled()
  })
})

describe('qualquer falha da saída volta a leitura ao aparelho sem travar (3.4)', () => {
  it('setSinkId recusado: a voz recua para a do aparelho, a queda é avisada e as próximas vão direto ao aparelho', async () => {
    const { leitura, noAparelho, quedas, reserva, saida } = montar({ escolheOk: false })
    expect(leitura.ler(FALA)).toBe('chamada') // tentou a saída
    await esperar()
    expect(quedas).toEqual(['falhou'])
    expect(reserva).toEqual([`recuo:${FALA.texto}`]) // a voz da nuvem recuou para a reserva do aparelho
    expect(leitura.naChamada()).toBe(false)
    expect(leitura.ler({ ...FALA, id: 'mic-2', texto: 'Thanks' })).toBe('aparelho')
    expect(noAparelho).toEqual(['Thanks'])
    // Não tenta a saída de novo.
    expect(saida().saida.escolher).toHaveBeenCalledTimes(1)
  })

  it('o áudio não toca (o dispositivo sumiu no meio): recua, avisa e segue no aparelho', async () => {
    const { leitura, quedas, reserva } = montar({ tocaOk: false })
    leitura.ler(FALA)
    await esperar()
    expect(quedas).toEqual(['falhou'])
    expect(reserva).toEqual([`recuo:${FALA.texto}`])
    expect(leitura.naChamada()).toBe(false)
  })

  it('erro inesperado ao enfileirar: cai para o aparelho e não lança', () => {
    const noAparelho: string[] = []
    const quedas: MotivoDaQueda[] = []
    const leitura = criarLeituraParaChamada({
      deviceId: 'cabo',
      vozNaturalDisponivel: true,
      lerNoAparelho: (i) => noAparelho.push(i.texto),
      aoCair: (m) => quedas.push(m),
      criarSaida: ({ aoCair }) => saidaFalsa({ aoCair }).saida,
      criarVoz: () => {
        throw new Error('sem AudioContext')
      },
    })
    expect(() => leitura.ler(FALA)).not.toThrow()
    expect(noAparelho).toEqual([FALA.texto])
    expect(quedas).toEqual(['falhou'])
  })

  it('encerrar fecha a saída', async () => {
    const { leitura, saida } = montar()
    leitura.ler(FALA)
    await leitura.encerrar()
    expect(saida().saida.encerrar).toHaveBeenCalled()
  })
})
