/**
 * CARACTERIZAÇÃO — a medição de uso da Fase 0 por HTTP, no modo público (openspec `economia-de-uso`, 1.1).
 *
 * Contratos gravados:
 * 1. Com a flag `medicao_de_uso` DESLIGADA (como nasce), `POST /api/me/medicao-do-dia` responde 404 e nada é gravado.
 * 2. Ligada: o relato válido soma uma pessoa nas células e responde 204; o repetido do mesmo dia responde 204 sem somar;
 *    campo a mais (texto) é 400.
 * 3. Perfil protegido (idade não declarada) entra só na contagem total do dia.
 * 4. Nenhuma linha guarda quem relatou: as tabelas não têm `user_id`, e a única marca por conta é a janela do dia em
 *    `usage_counters`.
 * 5. `GET /api/admin/medicao-de-uso` exige admin ou support e devolve o agregado com os grupos de menos de 5 suprimidos.
 */
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from './_app'

const hoje = () => new Date().toISOString().slice(0, 10)
const ontem = () => new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
const relato = (minutos: number, semIa = false) => ({
  v: 1,
  dia: ontem(),
  minutosAoVivo: minutos,
  aparelhoSemIaLocal: semIa,
})

describe('medição de uso (modo público)', () => {
  let s: AppDeTeste
  let admin: string
  let db: any
  let linhas: any

  const celulas = async () =>
    linhas(
      await db.execute(
        sql`select dimensao, valor, pessoas from medicao_de_uso_diaria where dia = ${ontem()} order by dimensao, valor`,
      ),
    ) as Array<{ dimensao: string; valor: string; pessoas: number }>

  beforeAll(async () => {
    s = await subirApp({ modo: 'publico' })
    ;({ db, linhas } = await s.load('../../server/db/db'))
    const { usersRepo } = await s.load('../../server/db/repositories/users')
    admin = await s.tokenAdulto('med-admin', { aal: 'aal2' })
    expect((await s.get('/api/me', admin)).status).toBe(200)
    await usersRepo.setRole('med-admin', 'admin')
  })
  afterAll(async () => {
    await s.encerrar()
  })

  it('flag desligada: 404 e nada gravado', async () => {
    const t = await s.tokenAdulto('med-desligada')
    const r = await s.post('/api/me/medicao-do-dia', relato(30), t)
    expect(r.status).toBe(404)
    expect(await celulas()).toEqual([])
  })

  it('ligada: soma uma vez por dia, recusa texto e não guarda quem relatou', async () => {
    expect((await s.put('/api/admin/flags/medicao_de_uso', { habilitada: true }, admin)).status).toBe(200)
    const t = await s.tokenAdulto('med-adulto')
    expect((await s.post('/api/me/medicao-do-dia', { ...relato(30), texto: 'olá' }, t)).status).toBe(400)
    expect((await s.post('/api/me/medicao-do-dia', relato(30), t)).status).toBe(204)
    expect((await s.post('/api/me/medicao-do-dia', relato(30), t)).status).toBe(204)
    expect(await celulas()).toEqual([
      { dimensao: 'franquia', valor: 'com_ia_local:abaixo_de_80', pessoas: 1 },
      { dimensao: 'minutos', valor: 'com_ia_local:20-40', pessoas: 1 },
      { dimensao: 'total', valor: 'adulto', pessoas: 1 },
    ])
    const colunas = linhas(
      await db.execute(
        sql`select table_name, column_name from information_schema.columns where table_name in ('medicao_de_uso_diaria', 'gasto_de_ia_por_nivel')`,
      ),
    ) as Array<{ column_name: string }>
    expect(colunas.map((c) => c.column_name)).not.toContain('user_id')
  })

  it('perfil protegido (idade não declarada) entra só na contagem total', async () => {
    const t = await s.token('med-protegido')
    expect((await s.post('/api/me/medicao-do-dia', relato(200, true), t)).status).toBe(204)
    const c = await celulas()
    expect(c.find((x) => x.valor === 'protegido')?.pessoas).toBe(1)
    expect(c.some((x) => x.valor.startsWith('sem_ia_local'))).toBe(false)
  })

  it('a leitura exige papel e suprime os grupos pequenos', async () => {
    const comum = await s.tokenAdulto('med-comum', { aal: 'aal2' })
    expect((await s.get('/api/me', comum)).status).toBe(200)
    expect((await s.get('/api/admin/medicao-de-uso')).status).toBe(401)
    expect((await s.get('/api/admin/medicao-de-uso', comum)).status).toBe(403)

    let r = await s.get('/api/admin/medicao-de-uso?dias=7', admin)
    expect(r.status).toBe(200)
    let a = (await r.json()) as any
    expect(a.minimoDoGrupo).toBe(5)
    expect(a.ate >= hoje()).toBe(true)
    // 1 adulto e 1 protegido ontem: tudo suprimido.
    expect(a.dias).toEqual([{ dia: ontem(), total: { adulto: null, protegido: null }, minutos: null, franquia: null }])

    for (let i = 0; i < 6; i++) {
      const t = await s.tokenAdulto(`med-mais-${i}`)
      expect((await s.post('/api/me/medicao-do-dia', relato(25), t)).status).toBe(204)
    }
    r = await s.get('/api/admin/medicao-de-uso?dias=7', admin)
    a = (await r.json()) as any
    expect(a.dias[0].total.adulto).toBe(7)
    expect(a.dias[0].minutos['com_ia_local:20-40']).toBe(7)
    expect(a.resumo.pessoasDiaAdultas).toBe(7)
    expect(a.resumo.minutosP50).toBeGreaterThanOrEqual(20)
  })
})
