/**
 * A ROTA INTELIGENTE VALENDO (openspec `rota-inteligente-valendo` 1.1 e 1.2): a flag `rota_inteligente` nasce desligada nas duas
 * cadeias; desligada, a rota é a de hoje (zero divergência); ligada, a política decide e a tabela aparelho × plano × tarefa ×
 * estado respeita as travas (consentimento, perfil, parcial nunca na nuvem) e reconcilia com o aparelho primeiro.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { FLAG_ROTA_INTELIGENTE } from '../src/core/planos'
import {
  type AparelhoDaRota,
  decidirRota,
  type EstadoDaRota,
  type PedidoDeRota,
  type PlanoDaRota,
  type TarefaDaRota,
  traducaoNaNuvemPrimeiro,
} from '../src/core/rota/politicaDeRota'
import { ID_DO_PARAKEET } from '../src/gateway/adapters/parakeetModelo'
import { routeStt, type SttRoute } from '../src/gateway/sttRouter'
import { aplicarPoliticaNaRota, comPoliticaValendo, divergenciaDaRotaDoStt } from '../src/lib/captura/conferenciaDaRota'
import { motorDaUltimaFala, seloDaFala } from '../src/lib/captura/seloDaFala'

const ler = (pasta: string, rel: string) => readFileSync(path.resolve('server/db', pasta, rel), 'utf8')

describe('a flag rota_inteligente nas duas cadeias', () => {
  const MIGRACOES = {
    'migrations-pg': '0074_flag_rota_inteligente',
    'migrations-sqlite': '0103_flag_rota_inteligente',
  } as const
  for (const [pasta, tag] of Object.entries(MIGRACOES)) {
    it(`${pasta}: journal crescente, snapshot encadeado e semente desligada e idempotente`, () => {
      const journal = JSON.parse(ler(pasta, 'meta/_journal.json')) as { entries: { tag: string; when: number }[] }
      const i = journal.entries.findIndex((e) => e.tag === tag)
      expect(i).toBeGreaterThan(0)
      expect(journal.entries[i].when).toBeGreaterThan(journal.entries[i - 1].when)
      const snap = JSON.parse(ler(pasta, `meta/${tag.slice(0, 4)}_snapshot.json`))
      const anterior = JSON.parse(ler(pasta, `meta/${journal.entries[i - 1].tag.slice(0, 4)}_snapshot.json`))
      expect(snap.prevId).toBe(anterior.id)
      expect(snap.id).not.toBe(anterior.id)
      const m = ler(pasta, `${tag}.sql`)
      expect(m).toContain(`'${FLAG_ROTA_INTELIGENTE}',`)
      expect(m).toContain(pasta === 'migrations-pg' ? "false, '{}'" : "0, '{}'")
      expect(m).toMatch(pasta === 'migrations-pg' ? /ON CONFLICT \(chave\) DO NOTHING/ : /INSERT OR IGNORE INTO flags/)
      expect(m).toMatch(/REVERS[ÃA]O/)
    })
  }

  it('docs/flags.md e o painel citam a chave', () => {
    expect(readFileSync('docs/flags.md', 'utf8')).toContain('| `rota_inteligente`')
    expect(readFileSync('src/components/views/admin/PainelFlags.tsx', 'utf8')).toMatch(/'rota_inteligente',/)
  })
})

// ───────────────────────────── a tabela ─────────────────────────────

const base: AparelhoDaRota = {
  tipo: 'desktop-com-gpu',
  leve: false,
  travando: false,
  gpuProvada: true,
  economiaDeDados: false,
  smallNaGpu: true,
  whisperNaGpu: false,
  shaderF16: false,
  navegador: { fala: false, falaNoAparelho: null, bipaAoReligar: false, tradutor: false },
  modelos: { opusMt: true, bergamot: false, llmLocal: false },
}
const APARELHOS: Record<string, AparelhoDaRota> = {
  'desktop com placa': base,
  'celular fraco': { ...base, tipo: 'celular-fraco', leve: true, gpuProvada: false, smallNaGpu: false },
  quest: { ...base, tipo: 'quest', leve: true, gpuProvada: false, smallNaGpu: false },
  'desktop com Parakeet': { ...base, parakeet: true },
}
const semTeto = { trechosNoMesS: null, trechosNoDiaS: null, aoVivoNoMesS: null, aoVivoNoDiaS: null }
const PLANOS: Record<string, PlanoDaRota> = {
  gratis: {
    nuvemPorTrechos: false,
    precisaoPorPadrao: false,
    nuvemAoVivo: false,
    traducaoNaNuvem: false,
    nuance: false,
    vozNeural: false,
    restante: semTeto,
  },
  plus: {
    nuvemPorTrechos: true,
    precisaoPorPadrao: true,
    nuvemAoVivo: false,
    traducaoNaNuvem: true,
    nuance: true,
    vozNeural: true,
    restante: semTeto,
  },
}
const abertoDemais: EstadoDaRota = {
  consentimentos: { nuvem: true, navegador: false },
  perfilPrivado: false,
  perfilProtegido: false,
  responsavelAutorizou: false,
  nuvemDisponivel: true,
  nuvemPausada: false,
  semRede: false,
  edicaoEstatica: false,
  nuvemDoSite: false,
  preferencia: { qualidade: 'auto', microfone: 'modelo' },
}
const ESTADOS: Record<string, Partial<EstadoDaRota>> = {
  aberto: {},
  'sem consentimento': { consentimentos: { nuvem: false, navegador: false } },
  privado: { perfilPrivado: true },
  protegido: { perfilProtegido: true },
  'nuvem em pausa': { nuvemPausada: true },
  'sem rede': { semRede: true },
  'aparelho primeiro': { aparelhoPrimeiro: true },
  'aparelho primeiro e áudio difícil': { aparelhoPrimeiro: true, audioDificil: true },
}
const TAREFAS: TarefaDaRota[] = ['stt-final', 'stt-parcial', 'mt-final', 'mt-parcial']

function pedido(a: string, pl: string, tarefa: TarefaDaRota, e: string, idioma = 'pt', ligada = true): PedidoDeRota {
  const p: PedidoDeRota = {
    tarefa,
    fonte: 'sistema',
    idioma,
    ...(tarefa.startsWith('mt') ? { idiomaDeDestino: idioma === 'pt' ? 'en' : 'pt' } : {}),
    aparelho: APARELHOS[a],
    plano: PLANOS[pl],
    estado: { ...abertoDemais, ...ESTADOS[e] },
  }
  return ligada ? comPoliticaValendo(p) : p
}

describe('a política valendo: a tabela aparelho × plano × tarefa × estado', () => {
  for (const a of Object.keys(APARELHOS))
    for (const pl of Object.keys(PLANOS))
      for (const e of Object.keys(ESTADOS))
        for (const tarefa of TAREFAS)
          for (const idioma of ['pt', 'en']) {
            const nome = `${a} / ${pl} / ${tarefa} / ${e} / ${idioma}`
            it(nome, () => {
              const d = decidirRota(pedido(a, pl, tarefa, e, idioma))
              const degraus = [d.rota, ...d.reservas].map((x) => x.degrau)
              const nuvem = degraus.some((g) => g.startsWith('nuvem'))
              // Sempre termina no aparelho.
              expect(d.reservas.at(-1)?.degrau ?? d.rota.degrau).toBe('modelo-no-aparelho')
              // Travas: o que nunca sai do aparelho não tem nuvem nem de reserva.
              if (e === 'privado' || e === 'protegido' || e === 'sem consentimento') expect(nuvem).toBe(false)
              if (e === 'nuvem em pausa' || e === 'sem rede') expect(d.rota.degrau.startsWith('nuvem')).toBe(false)
              // Plano sem nuvem não manda nada para fora.
              if (pl === 'gratis') expect(nuvem).toBe(false)
              // Parcial nunca na nuvem (rota nem reserva).
              if (tarefa.endsWith('parcial')) expect(nuvem).toBe(false)
            })
          }
})

describe('desligada, zero divergência com a rota de hoje', () => {
  it('a decisão sem a flag é a do routeStt (nuvem primeiro e modelo local) em toda a grade do STT final', () => {
    for (const a of ['desktop com placa']) {
      // (o celular e o Quest, com o dispositivo medido, estão na grade de `tests/politicaDeRota.test.ts`, "EQUIVALÊNCIA com hoje")
      for (const pl of Object.keys(PLANOS)) {
        const p = pedido(a, pl, 'stt-final', 'aberto', 'pt', false)
        const efetiva = routeStt({
          contentLang: 'pt',
          autoDetect: false,
          quality: 'auto',
          hasWebGpu: p.aparelho.gpuProvada === true,
          cloudAvailable: PLANOS[pl].nuvemPorTrechos,
          profileId: 'local-balanced',
        }) as Pick<SttRoute, 'preferCloud' | 'localModel' | 'dtype' | 'device'>
        // Só a nuvem do plano entra na conta: a política desligada responde a mesma pergunta.
        if (PLANOS[pl].nuvemPorTrechos === efetiva.preferCloud) {
          expect(divergenciaDaRotaDoStt(p, efetiva), `${a} / ${pl}`).toBeNull()
        }
      }
    }
  })
})

describe('reconciliação com o aparelho primeiro e o áudio difícil', () => {
  const comParakeet = (extra: Partial<EstadoDaRota>): PedidoDeRota => {
    const p = pedido('desktop com Parakeet', 'plus', 'stt-final', 'aberto', 'pt')
    return { ...p, estado: { ...p.estado, ...extra } }
  }

  it('flag do aparelho primeiro + Parakeet: valendo a política, o Parakeet transcreve e a nuvem fica de reserva', () => {
    const d = decidirRota(comParakeet({ aparelhoPrimeiro: true }))
    expect(d.rota).toMatchObject({ degrau: 'modelo-no-aparelho', motor: 'parakeet-v3' })
    expect(d.reservas[0]).toMatchObject({ degrau: 'nuvem-por-trechos', motivo: 'audio-dificil' })
  })

  it('áudio difícil: a nuvem primeiro com o motivo; o Parakeet fica de reserva', () => {
    const d = decidirRota(comParakeet({ aparelhoPrimeiro: true, audioDificil: true }))
    expect(d.rota).toMatchObject({ degrau: 'nuvem-por-trechos', motivo: 'audio-dificil' })
  })

  it('aplicarPoliticaNaRota mantém o nuvemNoAudioDificil só quando a decisão é o Parakeet com a nuvem para o difícil', () => {
    const efetiva: SttRoute = {
      localModel: ID_DO_PARAKEET,
      preferCloud: false,
      label: 'x',
      nuvemNoAudioDificil: true,
      parakeetDisponivelParaBaixar: false,
    }
    const dentro = aplicarPoliticaNaRota(efetiva, comParakeet({ aparelhoPrimeiro: true }))
    expect(dentro).toMatchObject({ preferCloud: false, localModel: ID_DO_PARAKEET, nuvemNoAudioDificil: true })
    expect(dentro.label).toContain('Parakeet')
    // Sem consentimento a nuvem some: a regra do áudio difícil não pode reaparecer.
    const semNuvem = aplicarPoliticaNaRota(
      efetiva,
      comParakeet({ aparelhoPrimeiro: true, consentimentos: { nuvem: false, navegador: false } }),
    )
    expect(semNuvem.preferCloud).toBe(false)
    expect(semNuvem.nuvemNoAudioDificil).toBeUndefined()
  })

  it('perfil protegido ou privado: a rota aplicada nunca prefere a nuvem', () => {
    for (const e of ['protegido', 'privado', 'sem consentimento']) {
      const p = pedido('desktop com placa', 'plus', 'stt-final', e)
      const rota = aplicarPoliticaNaRota({ localModel: 'x', preferCloud: true, label: 'nuvem' }, p)
      expect(rota.preferCloud, e).toBe(false)
    }
  })

  it('qualquer erro devolve a rota de hoje', () => {
    const efetiva: SttRoute = { localModel: 'x', preferCloud: true, label: 'nuvem' }
    const quebrado = { tarefa: 'nuance' } as unknown as PedidoDeRota
    expect(aplicarPoliticaNaRota(efetiva, quebrado)).toBe(efetiva)
  })
})

describe('a tradução: quem vai à nuvem primeiro', () => {
  it('desligada, é sempre (se há nuvem); valendo, só quem tem a precisão por padrão ou a nuvem do site', () => {
    expect(traducaoNaNuvemPrimeiro(false, false)).toBe(true)
    expect(traducaoNaNuvemPrimeiro(true, false)).toBe(false)
    expect(traducaoNaNuvemPrimeiro(true, true)).toBe(true)
    expect(traducaoNaNuvemPrimeiro(true, false, true)).toBe(true)
  })
})

describe('o aviso de mudança de rota espera o fim da fala (2.3)', () => {
  const dicas = { sistemaNoNavegador: false, micNoNavegador: false }
  const previsto = decidirRota(pedido('desktop com placa', 'plus', 'stt-final', 'aberto', 'pt'))

  it('o parcial que a nuvem ou o navegador atendeu não vira "mudou": só a última fala FINAL conta', () => {
    const falas = [
      { isPartial: true, engine: 'web-speech', source: 'system' as const },
      { isPartial: true, engine: 'groq-whisper', source: 'system' as const },
    ]
    const motor = motorDaUltimaFala(falas, dicas)
    expect(motor).toBeNull()
    const selo = seloDaFala(previsto, motor)
    expect(selo?.confirmado).toBe(false)
    expect(selo?.mudou).toBe(false)
  })

  it('quando o final chega, o selo passa a dizer o que aconteceu (e, se mudou, avisa)', () => {
    const falas = [
      { isPartial: true, engine: 'web-speech', source: 'system' as const },
      { isPartial: false, engine: 'whisper-base', source: 'system' as const },
    ]
    const motor = motorDaUltimaFala(falas, dicas)
    expect(motor).toBe('whisper-base')
    const selo = seloDaFala(previsto, motor)
    expect(selo?.confirmado).toBe(true)
    expect(selo?.mudou).toBe(true) // previsto: nuvem; atendeu o aparelho
  })
})
