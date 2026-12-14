/**
 * OS GANHOS DE AO VIVO POR ESTUDO POR HTTP (openspec `economia-de-uso`, tarefas 2.5, 2.7 e 2.8), no modo público.
 *
 * 1. Com as flags desligadas (como nascem) as rotas respondem 404 e nada é gravado.
 * 2. O servidor confere nas linhas GRAVADAS: meta (+30), rodada com 80% ou mais (+10, até 4) e 20 revisões certas (+5, até 4),
 *    com teto de 60 por dia. Reenviar não credita de novo. O corpo do pedido não carrega ganho nenhum.
 * 3. Perfil protegido não ganha minutos: a meta rende Seeds (o mesmo `meta:<dia>` da rota de crédito, nunca em dobro).
 * 4. A permissão de usar créditos: só adulto, atrás de `creditos_de_uso`, mudável.
 */
import { sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { type AppDeTeste, subirApp } from '../caracterizacao/_app'

const FUSO = 'America/Sao_Paulo'

describe('ganhos de minutos de Ao vivo (modo público)', () => {
  let s: AppDeTeste
  let admin: string
  let db: any
  let linhas: any
  let exerciseResultsRepo: any
  let sessionsRepo: any
  let vocabRepo: any

  const rodada = (u: string, roundId: string, jogo: string, certos: number, errados = 0) =>
    exerciseResultsRepo.addRodada(u, {
      roundId,
      exerciseKind: jogo,
      origem: 'baralho',
      score: certos,
      melhorSequencia: 1,
      itens: [
        ...Array.from({ length: certos }, (_, i) => ({ itemRef: `${roundId}-c${i}`, correct: 1, kind: 'drill' })),
        ...Array.from({ length: errados }, (_, i) => ({ itemRef: `${roundId}-e${i}`, correct: 0, kind: 'drill' })),
      ],
    })

  /** `n` revisões com nota de acerto. `daSessao`: os cartões nascem de uma captura (contam como palavras salvas da missão). */
  async function revisoes(u: string, n: number, daSessao = true) {
    const sessao = daSessao ? await sessionsRepo.create(u, { title: 'ganhos', kind: 'audio' }) : null
    const { cards } = await vocabRepo.bulkAdd(
      u,
      ['leverage', 'synergy', 'volatility', 'heuristics', 'resilience'].map((word) => ({
        word,
        back: `${word}-pt`,
        sentence: `we discuss ${word} here`,
        srcLang: 'en',
        tgtLang: 'pt',
        ...(sessao ? { sessionId: sessao.id } : {}),
      })),
    )
    for (let i = 0; i < n; i++) await vocabRepo.review(u, cards[i % cards.length].id, 3)
  }

  const conferir = async (t: string) => (await s.post('/api/me/ganhos-de-minutos', { fuso: FUSO }, t)).json() as any
  const saldo = async (t: string) => (await s.get(`/api/me/minutos-ao-vivo?fuso=${FUSO}`, t)).json() as any
  const razao = async (u: string) =>
    linhas(
      await db.execute(
        sql`select ganho_id, tipo, minutos from ganhos_de_minutos where user_id = ${u} order by ganho_id`,
      ),
    ) as Array<{ ganho_id: string; tipo: string; minutos: number }>

  beforeAll(async () => {
    s = await subirApp({ modo: 'publico' })
    ;({ db, linhas } = await s.load('../../server/db/db'))
    ;({ exerciseResultsRepo } = await s.load('../../server/db/repositories/exerciseResults'))
    ;({ sessionsRepo } = await s.load('../../server/db/repositories/sessions'))
    ;({ vocabRepo } = await s.load('../../server/db/repositories/vocab'))
    const { usersRepo } = await s.load('../../server/db/repositories/users')
    admin = await s.tokenAdulto('gm-admin', { aal: 'aal2' })
    expect((await s.get('/api/me', admin)).status).toBe(200)
    await usersRepo.setRole('gm-admin', 'admin')
  })
  afterAll(async () => {
    await s.encerrar()
  })

  it('flags desligadas: 404 nas quatro rotas e nada gravado', async () => {
    const t = await s.tokenAdulto('gm-desligada')
    expect((await s.get('/api/me/minutos-ao-vivo', t)).status).toBe(404)
    expect((await s.post('/api/me/ganhos-de-minutos', {}, t)).status).toBe(404)
    expect((await s.get('/api/me/permissao-de-creditos', t)).status).toBe(404)
    expect((await s.put('/api/me/permissao-de-creditos', { permite: true }, t)).status).toBe(404)
    expect(await razao('gm-desligada')).toEqual([])
  })

  it('só `minutos_ao_vivo` ligada: o saldo responde 0 e `ganhosAtivos` false, e o POST segue 404', async () => {
    expect((await s.put('/api/admin/flags/minutos_ao_vivo', { habilitada: true }, admin)).status).toBe(200)
    const t = await s.tokenAdulto('gm-so-saldo')
    expect(await saldo(t)).toMatchObject({ ganhosMin: 0, ganhosAtivos: false, semTeto: false, protegido: false })
    expect((await s.post('/api/me/ganhos-de-minutos', {}, t)).status).toBe(404)
  })

  it('o premiado `minutos-20` entra no saldo (`premiadoMin`) só com `premiado_minutos`, no dia do fuso gravado', async () => {
    const u = 'gm-premiado'
    const t = await s.tokenAdulto(u)
    const agora = Date.now()
    for (let i = 0; i < 2; i++)
      await db.execute(sql`INSERT INTO anuncios_premiados (user_id, exibicao_id, espaco, dia, iniciado_em, concluido_em)
        VALUES (${u}, ${`gmp${i}`.padEnd(32, '0')}, 'minutos-20', ${new Date(agora).toISOString().slice(0, 10)}, ${agora - 20_000}, ${agora})`)
    expect((await s.put('/api/admin/flags/premiado_minutos', { habilitada: false }, admin)).status).toBe(200)
    expect(await saldo(t)).toMatchObject({ premiadoMin: 0 })
    expect((await s.put('/api/admin/flags/premiado_minutos', { habilitada: true }, admin)).status).toBe(200)
    expect(await saldo(t)).toMatchObject({ premiadoMin: 40, ganhosMin: 0, ganhosAtivos: false })
    expect((await s.put('/api/admin/flags/premiado_minutos', { habilitada: false }, admin)).status).toBe(200)
  })

  describe('com `ganhos_por_estudo` ligada', () => {
    beforeAll(async () => {
      expect((await s.put('/api/admin/flags/ganhos_por_estudo', { habilitada: true }, admin)).status).toBe(200)
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('rodadas boas e 20 revisões certas: +10 por rodada (até 4) e +5 por 20 revisões, idempotente', async () => {
      /* As missões do dia são sorteadas pela data (`missoesDoDia`). Em dia sem a missão "palavras" (14/12/2026:
         revisar 15, rodada boa e jogo novo), as rodadas e as 20 revisões fecham a meta e o +30 entra junto das
         revisões. Fixa um dia COM "palavras" (30/11/2026: revisar 15, palavras 3, jogo novo), que estas revisões
         sem captura não fecham. */
      vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true })
      vi.setSystemTime(new Date('2026-11-30T15:00:00Z'))
      const u = 'gm-rodadas'
      const t = await s.tokenAdulto(u)
      for (let i = 1; i <= 5; i++) await rodada(u, `${u}-r${i}`, 'blitz', 8)
      await rodada(u, `${u}-ruim`, 'termo', 3, 7) // 30%: não conta
      const a = await conferir(t)
      expect(a.creditados.filter((g: any) => g.tipo === 'rodada')).toHaveLength(4)
      expect(a.ganhosMin).toBe(40)
      expect(a.proximo).toMatchObject({ tipo: 'meta' })

      await revisoes(u, 20, false)
      const b = await conferir(t)
      expect(b.creditados.map((g: any) => g.tipo)).toEqual(['revisoes'])
      expect(b.ganhosMin).toBe(45)

      const c = await conferir(t) // o reenvio
      expect(c.creditados).toEqual([])
      expect(c.ganhosMin).toBe(45)
      expect((await saldo(t)).ganhosMin).toBe(45)
      expect((await razao(u)).map((r) => r.ganho_id)).toHaveLength(5)
    })

    it('meta + rodadas + revisões somam no máximo 60 por dia e o resto não é creditado', async () => {
      const u = 'gm-teto'
      const t = await s.tokenAdulto(u)
      await revisoes(u, 40)
      await rodada(u, `${u}-a`, 'blitz', 20)
      await rodada(u, `${u}-b`, 'termo', 10)
      for (let i = 0; i < 3; i++) await rodada(u, `${u}-x${i}`, 'blitz', 10)
      const r = await conferir(t)
      expect(r.ganhosMin).toBe(60)
      const total = (await razao(u)).reduce((soma, g) => soma + Number(g.minutos), 0)
      expect(total).toBe(60)
      expect(r.proximo).toBeNull()
      expect((await conferir(t)).creditados).toEqual([])
    })

    it('o pedido não carrega ganho: campo a mais é 400', async () => {
      const t = await s.tokenAdulto('gm-corpo')
      expect((await s.post('/api/me/ganhos-de-minutos', { fuso: FUSO, minutos: 600 }, t)).status).toBe(400)
      expect((await s.post('/api/me/ganhos-de-minutos', { ganhoId: 'meta:2099-01-01' }, t)).status).toBe(400)
      expect(await razao('gm-corpo')).toEqual([])
    })

    it('perfil protegido não ganha minuto nenhum; a meta rende Seeds uma vez só', async () => {
      const u = 'gm-menor'
      const t = await s.token(u) // idade não declarada = protegido
      await revisoes(u, 20)
      for (let i = 0; i < 3; i++) await rodada(u, `${u}-r${i}`, 'blitz', 10)
      await rodada(u, `${u}-j`, 'termo', 10)
      const a = await conferir(t)
      expect(a).toMatchObject({ protegido: true, ganhosMin: 0, creditados: [] })
      expect(await razao(u)).toEqual([])
      expect((await saldo(t)).ganhosMin).toBe(0)
      const seeds = async () =>
        Number(
          linhas(await db.execute(sql`select coalesce(sum(amount), 0) as n from seed_credits where user_id = ${u}`))[0]
            .n,
        )
      const depois = await seeds()
      expect(a.seedsCreditadas).toBe(depois)
      expect((await conferir(t)).seedsCreditadas).toBe(0)
      expect(await seeds()).toBe(depois)
    })
  })

  describe('a permissão de usar créditos', () => {
    it('desligada: 404; ligada: o adulto grava e muda, o perfil protegido recebe 403', async () => {
      const adulto = await s.tokenAdulto('gm-perm')
      expect((await s.get('/api/me/permissao-de-creditos', adulto)).status).toBe(404)
      expect((await s.put('/api/admin/flags/creditos_de_uso', { habilitada: true }, admin)).status).toBe(200)

      expect(await (await s.get('/api/me/permissao-de-creditos', adulto)).json()).toEqual({ permite: null })
      expect((await s.put('/api/me/permissao-de-creditos', { permite: 'sim' }, adulto)).status).toBe(400)
      expect(await (await s.put('/api/me/permissao-de-creditos', { permite: true }, adulto)).json()).toEqual({
        permite: true,
      })
      expect(await (await s.get('/api/me/permissao-de-creditos', adulto)).json()).toEqual({ permite: true })
      await s.put('/api/me/permissao-de-creditos', { permite: false }, adulto)
      expect(await (await s.get('/api/me/permissao-de-creditos', adulto)).json()).toEqual({ permite: false })

      const menor = await s.token('gm-perm-menor')
      expect((await s.get('/api/me/permissao-de-creditos', menor)).status).toBe(403)
      expect((await s.put('/api/me/permissao-de-creditos', { permite: true }, menor)).status).toBe(403)
    })
  })
})
