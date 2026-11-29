/**
 * O NÍVEL "AO VIVO" atrás de `ProvedorAoVivo` (openspec `interprete-ao-vivo`, 2.1, 2.3, 2.5, 2.6 e 3.1): contrato do provedor,
 * duas sessões por sentido, queda automática para a cascata e medidor. Só o provedor de ENSAIO: nenhuma rede, chave ou gasto.
 */
import { describe, expect, it } from 'vitest'

import {
  abrirInterpreteAoVivo,
  criarMedidorAoVivo,
  FALAS_LENTAS_PARA_CAIR,
  LIMITE_DE_ATRASO_MS,
} from '../src/core/aoVivo/interpreteAoVivo'
import {
  configsDasSessoes,
  CUSTO_POR_HORA_DE_REFERENCIA_USD,
  type MotivoDaQueda,
  PARES_DO_PORTAO,
} from '../src/core/aoVivo/provedorAoVivo'
import { criarProvedorDeEnsaio, type FalaDoRoteiro, ID_DO_ENSAIO } from '../src/core/aoVivo/provedorDeEnsaio'

const TAXA = 16000
const bloco = (ms: number) => new Float32Array(Math.round((ms / 1000) * TAXA))
const fala = (atrasoMs = 1500, duracaoMs = 1000): FalaDoRoteiro => ({
  entrada: 'Olá',
  saida: 'Hello',
  duracaoMs,
  atrasoMs,
})

describe('configsDasSessoes: um destino por sessão', () => {
  it('abre duas sessões, uma por sentido, sem eco e com as duas transcrições', () => {
    const [a, b] = configsDasSessoes({ meu: 'pt-BR', outro: 'en-US' }, 'modelo-fixo-1')
    expect(a).toEqual({
      sentido: 'meu-para-outro',
      origem: 'pt',
      destino: 'en',
      ecoDoDestino: false,
      transcricaoDeEntrada: true,
      transcricaoDeSaida: true,
      modelo: 'modelo-fixo-1',
    })
    expect(b).toMatchObject({ sentido: 'outro-para-meu', origem: 'en', destino: 'pt', modelo: 'modelo-fixo-1' })
  })

  it('o portão cobra os oito sentidos de pt, en, es e zh', () => {
    expect(PARES_DO_PORTAO).toHaveLength(8)
    expect(PARES_DO_PORTAO).toContainEqual(['zh', 'en'])
    expect(PARES_DO_PORTAO).toContainEqual(['pt', 'es'])
  })
})

describe('o provedor de ensaio (contrato)', () => {
  it('é gratuito, tem id fixo e responde por fala quando o áudio chega ao fim dela', () => {
    const p = criarProvedorDeEnsaio({ roteiro: { 'meu-para-outro': [fala(1200, 1000)] } })
    expect(p).toMatchObject({ id: ID_DO_ENSAIO, pago: false })
    const [config] = configsDasSessoes({ meu: 'pt', outro: 'en' }, 'm')
    const s = p.abrir(config)
    const eventos: string[] = []
    s.aoEvento((e) => eventos.push(e.tipo))
    s.enviarAudio(bloco(500), TAXA)
    expect(eventos).toEqual([])
    s.enviarAudio(bloco(600), TAXA)
    expect(eventos).toEqual(['entrada', 'saida', 'audio', 'fim-da-fala'])
  })

  it('fechada, a sessão não responde mais', () => {
    const p = criarProvedorDeEnsaio({ roteiro: { 'meu-para-outro': [fala()] } })
    const s = p.abrir(configsDasSessoes({ meu: 'pt', outro: 'en' }, 'm')[0])
    const eventos: string[] = []
    s.aoEvento((e) => eventos.push(e.tipo))
    s.fechar()
    s.enviarAudio(bloco(5000), TAXA)
    expect(eventos).toEqual([])
  })
})

function montar(o: {
  roteiro: Parameters<typeof criarProvedorDeEnsaio>[0]['roteiro']
  cobertura?: (a: string, b: string) => boolean
  falharDepoisDe?: { falas: number; motivo: MotivoDaQueda }
  tetoMin?: number
}) {
  const quedas: MotivoDaQueda[] = []
  const textos: string[] = []
  const medidor = criarMedidorAoVivo({ tetoMin: o.tetoMin ?? 60 })
  const ao = abrirInterpreteAoVivo({
    provedor: criarProvedorDeEnsaio({ roteiro: o.roteiro, cobertura: o.cobertura, falharDepoisDe: o.falharDepoisDe }),
    idiomas: { meu: 'pt', outro: 'en' },
    modelo: 'm',
    medidor,
    aoCair: (m) => quedas.push(m),
    aoTexto: (t) => textos.push(`${t.sentido}:${t.tipo}:${t.texto}`),
  })
  return { ao, quedas, textos, medidor }
}

describe('abrirInterpreteAoVivo', () => {
  it('cada fonte alimenta a sessão do SEU sentido; as transcrições chegam por sentido', () => {
    const { ao, textos, quedas } = montar({
      roteiro: {
        'meu-para-outro': [{ entrada: 'Oi', saida: 'Hi', duracaoMs: 1000, atrasoMs: 1000 }],
        'outro-para-meu': [{ entrada: 'Hey', saida: 'Ei', duracaoMs: 1000, atrasoMs: 1000 }],
      },
    })
    ao.enviarAudio('meu-para-outro', bloco(1000), TAXA)
    expect(textos).toEqual(['meu-para-outro:entrada:Oi', 'meu-para-outro:saida:Hi'])
    ao.enviarAudio('outro-para-meu', bloco(1000), TAXA)
    expect(textos.slice(2)).toEqual(['outro-para-meu:entrada:Hey', 'outro-para-meu:saida:Ei'])
    expect(ao.nivel()).toBe('ao-vivo')
    expect(quedas).toEqual([])
  })

  it('sem cobertura de UM sentido nem abre: cai para a cascata uma vez, motivo cobertura', () => {
    const { ao, quedas } = montar({ roteiro: {}, cobertura: (o, d) => !(o === 'en' && d === 'pt') })
    expect(ao.nivel()).toBe('cascata')
    expect(quedas).toEqual(['cobertura'])
    ao.enviarAudio('meu-para-outro', bloco(1000), TAXA) // não lança nem conta
  })

  it('três falas lentas SEGUIDAS caem para a cascata; uma rápida no meio zera a contagem', () => {
    const lenta = fala(LIMITE_DE_ATRASO_MS + 1)
    const rapida = fala(900)
    const intercalado = montar({ roteiro: { 'meu-para-outro': [lenta, lenta, rapida, lenta, lenta] } })
    intercalado.ao.enviarAudio('meu-para-outro', bloco(5000), TAXA)
    expect(intercalado.ao.nivel()).toBe('ao-vivo')
    expect(intercalado.quedas).toEqual([])

    const seguidas = montar({
      roteiro: { 'meu-para-outro': Array.from({ length: FALAS_LENTAS_PARA_CAIR }, () => lenta) },
    })
    seguidas.ao.enviarAudio('meu-para-outro', bloco(5000), TAXA)
    expect(seguidas.ao.nivel()).toBe('cascata')
    expect(seguidas.quedas).toEqual(['latencia'])
  })

  it('erro de rede ou de crédito do provedor: cai UMA vez, com o motivo, e para de ouvir', () => {
    for (const motivo of ['rede', 'credito'] as const) {
      const { ao, quedas, textos } = montar({
        roteiro: { 'meu-para-outro': [fala(), fala()] },
        falharDepoisDe: { falas: 1, motivo },
      })
      ao.enviarAudio('meu-para-outro', bloco(5000), TAXA)
      ao.enviarAudio('meu-para-outro', bloco(5000), TAXA)
      expect(quedas).toEqual([motivo])
      expect(ao.nivel()).toBe('cascata')
      expect(textos.length).toBeLessThanOrEqual(2) // só a primeira fala chegou
    }
  })

  it('o teto de minutos derruba para a cascata em vez de bloquear, e o áudio do teto não vai ao provedor', () => {
    const { ao, quedas, medidor } = montar({ roteiro: { 'meu-para-outro': [fala()] }, tetoMin: 0.05 }) // 3 s
    ao.enviarAudio('meu-para-outro', bloco(2000), TAXA)
    expect(ao.nivel()).toBe('ao-vivo')
    ao.enviarAudio('meu-para-outro', bloco(2000), TAXA)
    expect(quedas).toEqual(['teto'])
    expect(medidor.tetoAtingido()).toBe(true)
    expect(medidor.minutosRestantes()).toBe(0)
  })

  it('fechar desliga as sessões e depois da queda enviar áudio é no-op', () => {
    const { ao, textos } = montar({ roteiro: { 'meu-para-outro': [fala()] } })
    ao.fechar()
    ao.enviarAudio('meu-para-outro', bloco(5000), TAXA)
    expect(textos).toEqual([])
  })
})

describe('medidor', () => {
  it('conta minutos e custo pela referência; nunca é "ilimitado" (o teto sempre existe)', () => {
    const m = criarMedidorAoVivo({ tetoMin: 120 })
    m.somar(3_600_000)
    expect(m.minutos()).toBe(60)
    expect(m.custoUsd()).toBeCloseTo(CUSTO_POR_HORA_DE_REFERENCIA_USD, 6)
    expect(m.minutosRestantes()).toBe(60)
    m.somar(-5000)
    expect(m.minutos()).toBe(60)
  })
})
