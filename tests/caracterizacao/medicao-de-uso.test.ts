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
 * 5. `GET /api/admin/medicao-de-uso` exige admin ou support, só aceita `?bloco=N` (28 dias fixos, já fechado) e devolve o
 *    agregado arredondado a 5, com os grupos de menos de 5 suprimidos e sem detalhe por dia.
 */
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type AppDeTeste, subirApp } from './_app'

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
    /* O RELÓGIO FIXO. Os relatos caem em "ontem" e o caso do bloco fechado semeia 05/12 à mão: com o relógio real,
       em 06/12 (UTC) os dois eram o mesmo dia e a semente batia na chave primária das células (falhou na CI em
       06/12/2026). Com "hoje" em 10/12 os relatos vão para 09/12, dentro do bloco 0 e longe da semente. */
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date('2026-12-10T12:00:00Z'))
    s = await subirApp({ modo: 'publico' })
    ;({ db, linhas } = await s.load('../../server/db/db'))
    const { usersRepo } = await s.load('../../server/db/repositories/users')
    admin = await s.tokenAdulto('med-admin', { aal: 'aal2' })
    expect((await s.get('/api/me', admin)).status).toBe(200)
    await usersRepo.setRole('med-admin', 'admin')
  })
  afterAll(async () => {
    await s.encerrar()
    vi.useRealTimers()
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

  it('a leitura exige papel, só aceita bloco fixo e não publica o bloco aberto', async () => {
    const comum = await s.tokenAdulto('med-comum', { aal: 'aal2' })
    expect((await s.get('/api/me', comum)).status).toBe(200)
    expect((await s.get('/api/admin/medicao-de-uso')).status).toBe(401)
    expect((await s.get('/api/admin/medicao-de-uso', comum)).status).toBe(403)
    // janela de tamanho livre não existe: qualquer outro parâmetro é 400
    for (const q of ['?dias=7', '?de=2026-11-01&ate=2026-11-28', '?bloco=0&dias=1', '?bloco=-1', '?bloco=abc']) {
      expect((await s.get(`/api/admin/medicao-de-uso${q}`, admin)).status, q).toBe(400)
    }
    // o bloco 0 começa em 30/11/2026 e o corrente nunca é publicado
    if (Date.now() < Date.parse('2026-12-31T00:00:00Z')) {
      expect((await s.get('/api/admin/medicao-de-uso', admin)).status).toBe(404)
      expect((await s.get('/api/admin/medicao-de-uso?bloco=0', admin)).status).toBe(404)
    }
  })

  it('bloco fechado: arredondado, suprimido e sem detalhe por dia', async () => {
    const { lerAgregadoDaMedicao } = await s.load('../../server/lib/medicaoDeUso')
    for (const [valor, dimensao, pessoas] of [
      ['adulto', 'total', 23],
      ['com_ia_local:20-40', 'minutos', 21],
      ['sem_ia_local:180+', 'minutos', 2],
      ['sem_ia_local:esgotada', 'franquia', 2],
      ['protegido', 'total', 3],
    ] as const) {
      await db.execute(
        sql`insert into medicao_de_uso_diaria (dia, dimensao, valor, pessoas) values ('2026-12-05', ${dimensao}, ${valor}, ${pessoas})`,
      )
    }
    expect(await lerAgregadoDaMedicao(0, Date.parse('2026-12-29T12:00:00Z'))).toBeNull() // ainda no prazo do atrasado
    const a = await lerAgregadoDaMedicao(0, Date.parse('2027-01-02T12:00:00Z'))
    expect(a).not.toBeNull()
    expect(a.de).toBe('2026-11-30')
    expect(a.total).toEqual({ adulto: 25, protegido: null })
    expect(a.minutos['20-40']).toBeNull() // complementar: 23 − 21 revelaria os 2
    expect(a.minutos['180+']).toBeNull()
    expect(a.aparelho.sem_ia_local).toBeNull()
    expect('dias' in a).toBe(false)
  })
})
