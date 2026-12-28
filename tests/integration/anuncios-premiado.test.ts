/**
 * A RECOMPENSA DO PREMIADO É DO SERVIDOR (spec `anuncios-no-gratis`, "O premiado é sempre escolha") — por
 * HTTP, no modo público, com a montagem de produção (`criarApp()`).
 *
 * Na web não há verificação servidor a servidor da rede de anúncios (R32): a recompensa é um aperto de mão em
 * dois passos. `POST /api/anuncios/premiado/iniciar { espaco }` confere o que o servidor enxerga (flag, perfil,
 * tetos) e devolve um `exibicaoId`; a página do anúncio avisa o app do fim, e o app chama
 * `POST /api/anuncios/premiado/concluir { exibicaoId }`, que credita UMA vez. O que se prova:
 *  - idempotência: concluir duas vezes (inclusive ao mesmo tempo) credita uma só;
 *  - prazo: exibição iniciada há mais de 10 min não credita (410);
 *  - duração mínima (R33): concluir menos de 15 s depois de iniciar é 409 `cedo_demais` — por isso os casos
 *    abaixo recuam `iniciado_em` 16 s antes de concluir, como faria um anúncio assistido;
 *  - plano sem anúncios (pagante, teste de 3 dias) → 403 `sem_anuncios`, nas duas pontas;
 *  - `nuvem-30`: só com a nuvem do Grátis ligada (409 `alivio_desligado`) e no máximo 2 por pessoa no dia;
 *  - 3 exibições pendentes nos últimos 10 min → 429 `exibicoes_pendentes`;
 *  - tetos do dia UTC, contados no `concluido_em`: 5 por pessoa e 2.000 no total → 429 `teto_do_dia`;
 *    o dia de ontem não conta;
 *  - perfil protegido (menor ou idade não declarada) → 403 `perfil_protegido`, nas duas pontas;
 *  - flag `anuncios` desligada → 404 `anuncios_desligados`, nas duas pontas;
 *  - `exibicaoId` desconhecido ou de outra conta → 404;
 *  - `nuvem-30` soma 30 min à franquia de nuvem do mês: aparece em `GET /api/me/uso` e vale na reserva;
 *  - só os espaços ATIVOS (`ESPACOS_PREMIADOS_ATIVOS`: nenhum desde 27/12/2026) abrem e concluem exibição; os outros
 *    → 400 `espaco_inativo`, nas duas pontas. Os casos ligam os que precisam com `definirEspacosAtivosParaTestes`
 *    (exportada pela rota, recusada em produção); antes de cada caso ficam ligados os dois de Seeds;
 *  - `nuvem-30`: no máximo 10 por pessoa no mês UTC (5 h) → 429 `teto_do_mes`, nas duas pontas;
 *  - conta com menos de 3 dias (ou sem linha em `users`) → 403 `conta_nova` no `iniciar`. Por isso o
 *    `tokenAdulto` daqui provisiona a conta com 31 dias de idade (o `nuvem-30` exige 30; ver
 *    `anuncios-premiado-antifraude.test.ts`, que também cobre os tetos por IP e por rede).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type AppDeTeste, subirApp } from '../caracterizacao/_app'
import { clienteSql } from '../harness/clienteSql'

let s: AppDeTeste
let flags: any
let economia: any
let quota: any
let planos: any
let rota: any
let premiado: any
let client: { execute: (q: string | { sql: string; args?: unknown[] }) => Promise<{ rows: any[] }> }

const hoje = () => new Date().toISOString().slice(0, 10)
const ontem = () => new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)

/** `AAAA-MM-DD` de alguém com `anos` completos hoje (aniversário há ~40 dias). */
function nascidoHa(anos: number): string {
  const d = new Date(Date.now() - 40 * 86_400_000)
  d.setUTCFullYear(d.getUTCFullYear() - anos)
  return d.toISOString().slice(0, 10)
}

const DIA_MS = 86_400_000

/** Provisiona a conta `sub` criada há `dias` dias (a recompensa exige 3). */
async function contaCriadaHa(sub: string, dias: number): Promise<void> {
  const em = Date.now() - dias * DIA_MS
  await client.execute({
    sql: `INSERT INTO users (id, created_at, updated_at, role, status) VALUES (?, ?, ?, 'user', 'active')
          ON CONFLICT (id) DO UPDATE SET created_at = excluded.created_at`,
    args: [sub, em, em],
  })
}

/** Adulto declarado, com conta de 31 dias: passa da porta `conta_nova` (inclusive a de 30 dias do `nuvem-30`). */
async function tokenAdulto(sub: string): Promise<string> {
  const t = await s.tokenAdulto(sub)
  await contaCriadaHa(sub, 31)
  return t
}

/** Os dois que davam Seeds: fora do ar desde 27/12/2026 (o app não mostra mais Seeds). Ligados aqui para exercitar o aperto de mão. */
const ESPACOS_DE_SEEDS = ['fim-premiado', 'loja-seeds']

/** Liga todos os espaços premiados (os casos de `tema-24h`, `ajuda-premiada` e `nuvem-30`). */
const ativarTodosOsEspacos = () => rota.definirEspacosAtivosParaTestes(premiado.ESPACOS_PREMIADOS)

const iniciar = (token: string, espaco: string) => s.post('/api/anuncios/premiado/iniciar', { espaco }, token)
const concluir = (token: string, exibicaoId: string) => s.post('/api/anuncios/premiado/concluir', { exibicaoId }, token)

/** Recua o início da exibição `ms` no tempo (o anúncio "passou" enquanto isso). */
async function recuar(exibicaoId: string, ms: number): Promise<void> {
  await client.execute({
    sql: 'UPDATE anuncios_premiados SET iniciado_em = iniciado_em - ? WHERE exibicao_id = ?',
    args: [ms, exibicaoId],
  })
}

/**
 * Abre uma exibição. `assistida` (o padrão) recua o início 16 s: a duração mínima (15 s) já passou, como num
 * anúncio assistido até o fim. Com `false`, a exibição acabou de começar.
 */
async function exibicao(token: string, espaco: string, assistida = true): Promise<string> {
  const r = await iniciar(token, espaco)
  expect(r.status).toBe(200)
  const { exibicaoId } = await r.json()
  expect(exibicaoId).toMatch(/^[0-9a-f]{32}$/)
  if (assistida) await recuar(exibicaoId, 16_000)
  return exibicaoId
}

async function ligarAnuncios(ligada: boolean): Promise<void> {
  await flags.definirFlag('anuncios', { habilitada: ligada }, 'teste')
}
async function ligarAlivio(ligada: boolean): Promise<void> {
  await flags.definirFlag('nuvem_gratuita_alivio', { habilitada: ligada }, 'teste')
}

const seedsDe = async (u: string): Promise<number> => (await economia.totaisCreditados(u)).seedsCreditadas

beforeAll(async () => {
  s = await subirApp({ modo: 'publico' })
  flags = await s.load('../../server/lib/flags')
  ;({ economiaRepo: economia } = await s.load('../../server/db/repositories/economia'))
  quota = await s.load('../../server/lib/usageQuota')
  planos = await s.load('../../src/core/planos')
  rota = await s.load('../../server/routes/anuncios')
  premiado = await s.load('../../src/core/anuncios/premiado')
  client = clienteSql(await s.load('../../server/db/db'))
})
afterAll(async () => {
  await s.encerrar()
})
beforeEach(async () => {
  await ligarAnuncios(true)
  await ligarAlivio(true)
  rota.definirEspacosAtivosParaTestes(ESPACOS_DE_SEEDS)
})
afterEach(async () => {
  /* O teto global é do app inteiro: cada caso começa do zero. E todos os casos chegam do mesmo IP (127.0.0.1):
     o teto por IP e por rede também recomeça. */
  await client.execute('DELETE FROM anuncios_premiados')
  await client.execute(`DELETE FROM usage_counters WHERE metric = 'premiado:ip'`)
})

describe('os tetos ficam em src/core/planos.ts', () => {
  it('5 por pessoa e 2.000 no total, por dia; 2 de nuvem; 3 pendentes; 15 s de duração mínima', () => {
    expect(planos.LIMITE_DE_PREMIADOS_POR_DIA).toBe(5)
    expect(planos.TETO_GLOBAL_DE_PREMIADOS_POR_DIA).toBe(2000)
    expect(planos.LIMITE_DE_NUVEM_30_POR_DIA).toBe(2)
    expect(planos.LIMITE_DE_NUVEM_30_POR_MES).toBe(10)
    expect(planos.LIMITE_DE_PREMIADOS_PENDENTES).toBe(3)
    expect(planos.DURACAO_MINIMA_DA_EXIBICAO_MS).toEqual({
      'fim-premiado': 15_000,
      'ajuda-premiada': 15_000,
      'tema-24h': 15_000,
      'nuvem-30': 15_000,
      'loja-seeds': 15_000,
      'minutos-20': 15_000,
    })
  })
})

describe('flag anuncios desligada', () => {
  it('iniciar e concluir respondem 404 anuncios_desligados, e nada é gravado', async () => {
    const t = await tokenAdulto('ad-flag-off')
    const id = await exibicao(t, 'loja-seeds')
    await ligarAnuncios(false)
    const r = await iniciar(t, 'loja-seeds')
    expect(r.status).toBe(404)
    expect((await r.json()).code).toBe('anuncios_desligados')
    const r2 = await concluir(t, id)
    expect(r2.status).toBe(404)
    expect((await r2.json()).code).toBe('anuncios_desligados')
    expect(await seedsDe('ad-flag-off')).toBe(0)
  })
})

describe('perfil protegido nunca chega à recompensa', () => {
  it('idade não declarada: 403 perfil_protegido', async () => {
    const t = await s.token('ad-sem-idade')
    const r = await iniciar(t, 'fim-premiado')
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('perfil_protegido')
  })

  it('menor declarado: 403 perfil_protegido, e nenhuma linha nasce', async () => {
    const t = await s.token('ad-menor')
    expect((await s.put('/api/me/idade', { nascimento: nascidoHa(16) }, t)).status).toBe(200)
    const r = await iniciar(t, 'fim-premiado')
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('perfil_protegido')
    const { rows } = await client.execute(
      `SELECT count(*)::int AS n FROM anuncios_premiados WHERE user_id = 'ad-menor'`,
    )
    expect(rows[0].n).toBe(0)
  })

  it('concluir também confere: uma exibição de quem virou protegido não credita', async () => {
    const t = await tokenAdulto('ad-virou-menor')
    const id = await exibicao(t, 'loja-seeds')
    await client.execute(`DELETE FROM idades_declaradas WHERE user_id = 'ad-virou-menor'`)
    const r = await concluir(t, id)
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('perfil_protegido')
    expect(await seedsDe('ad-virou-menor')).toBe(0)
  })
})

describe('o pedido', () => {
  it('espaço que não é premiado (ou inexistente) é 400', async () => {
    const t = await tokenAdulto('ad-espaco')
    expect((await iniciar(t, 'inicio-nativo')).status).toBe(400)
    expect((await iniciar(t, 'nao-existe')).status).toBe(400)
  })

  it('exibicaoId desconhecido ou de outra conta é 404, e nada é creditado', async () => {
    const a = await tokenAdulto('ad-dono')
    const b = await tokenAdulto('ad-outro')
    const id = await exibicao(a, 'loja-seeds')
    const r = await concluir(b, id)
    expect(r.status).toBe(404)
    expect((await r.json()).code).toBe('exibicao_desconhecida')
    expect((await concluir(b, 'f'.repeat(32))).status).toBe(404)
    expect(await seedsDe('ad-outro')).toBe(0)
    /* O dono continua podendo concluir a dele. */
    expect((await concluir(a, id)).status).toBe(200)
  })
})

describe('idempotência', () => {
  it('Seeds: a primeira conclusão credita, a segunda responde jaCreditado sem creditar de novo', async () => {
    const t = await tokenAdulto('ad-seeds')
    const id = await exibicao(t, 'loja-seeds')
    const r = await concluir(t, id)
    expect(r.status).toBe(200)
    const corpo = await r.json()
    expect(corpo).toMatchObject({ jaCreditado: false, espaco: 'loja-seeds', recompensa: { tipo: 'seeds', seeds: 15 } })
    expect(await seedsDe('ad-seeds')).toBe(15)

    const r2 = await concluir(t, id)
    expect(r2.status).toBe(200)
    expect(await r2.json()).toMatchObject({ jaCreditado: true, recompensa: { tipo: 'seeds', seeds: 15 } })
    expect(await seedsDe('ad-seeds')).toBe(15)
  })

  it('duas conclusões AO MESMO TEMPO creditam uma vez só', async () => {
    const t = await tokenAdulto('ad-corrida')
    const id = await exibicao(t, 'fim-premiado')
    const rs = await Promise.all([concluir(t, id), concluir(t, id), concluir(t, id)])
    const corpos = await Promise.all(rs.map((r) => r.json()))
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200])
    expect(corpos.filter((c) => c.jaCreditado === false)).toHaveLength(1)
    expect(await seedsDe('ad-corrida')).toBe(10)
  })

  it('tema-24h devolve a liberação com o fim; ajuda-premiada, a ajuda da rodada (sem Seeds)', async () => {
    ativarTodosOsEspacos()
    const t = await tokenAdulto('ad-tema')
    const antes = Date.now()
    const r = await concluir(t, await exibicao(t, 'tema-24h'))
    const corpo = await r.json()
    expect(corpo.recompensa.tipo).toBe('tema-24h')
    expect(corpo.recompensa.ateEm).toBeGreaterThanOrEqual(antes + 24 * 3600_000)
    const r2 = await concluir(t, await exibicao(t, 'ajuda-premiada'))
    expect((await r2.json()).recompensa).toEqual({ tipo: 'ajuda' })
    expect(await seedsDe('ad-tema')).toBe(0)
  })
})

describe('prazo de 10 minutos', () => {
  it('exibição iniciada há mais de 10 min não credita (410), e continua não creditando', async () => {
    const t = await tokenAdulto('ad-prazo')
    const id = await exibicao(t, 'loja-seeds')
    await client.execute({
      sql: 'UPDATE anuncios_premiados SET iniciado_em = ? WHERE exibicao_id = ?',
      args: [Date.now() - 10 * 60_000 - 1000, id],
    })
    const r = await concluir(t, id)
    expect(r.status).toBe(410)
    expect((await r.json()).code).toBe('exibicao_expirada')
    expect((await concluir(t, id)).status).toBe(410)
    expect(await seedsDe('ad-prazo')).toBe(0)
  })

  it('dentro do prazo (9 min) credita', async () => {
    const t = await tokenAdulto('ad-prazo-ok')
    const id = await exibicao(t, 'loja-seeds')
    await client.execute({
      sql: 'UPDATE anuncios_premiados SET iniciado_em = ? WHERE exibicao_id = ?',
      args: [Date.now() - 9 * 60_000, id],
    })
    expect((await concluir(t, id)).status).toBe(200)
    expect(await seedsDe('ad-prazo-ok')).toBe(15)
  })
})

describe('teto por pessoa (5 por dia UTC, contado na conclusão)', () => {
  it('a sexta exibição não começa: 429 teto_do_dia', async () => {
    const t = await tokenAdulto('ad-teto')
    for (let i = 0; i < 5; i++) expect((await concluir(t, await exibicao(t, 'fim-premiado'))).status).toBe(200)
    const r = await iniciar(t, 'fim-premiado')
    expect(r.status).toBe(429)
    expect((await r.json()).code).toBe('teto_do_dia')
    expect(await seedsDe('ad-teto')).toBe(50)
    /* O teto é da pessoa: outra conta continua. */
    const outra = await tokenAdulto('ad-teto-outra')
    expect((await iniciar(outra, 'fim-premiado')).status).toBe(200)
  })

  it('iniciadas antes do teto não furam: a conclusão também confere', async () => {
    const t = await tokenAdulto('ad-teto-pendentes')
    for (let i = 0; i < 3; i++) expect((await concluir(t, await exibicao(t, 'fim-premiado'))).status).toBe(200)
    /* 3 pendentes (o máximo), abertas com 3 concluídas: só cabem mais 2. */
    const ids: string[] = []
    for (let i = 0; i < 3; i++) ids.push(await exibicao(t, 'fim-premiado'))
    const rs = await Promise.all(ids.map((id) => concluir(t, id)))
    const status = rs.map((r) => r.status)
    expect(status.filter((x) => x === 200)).toHaveLength(2)
    expect(status.filter((x) => x === 429)).toHaveLength(1)
    expect(await seedsDe('ad-teto-pendentes')).toBe(50)
  })

  it('o dia de ontem não conta no teto de hoje', async () => {
    const t = await tokenAdulto('ad-ontem')
    for (let i = 0; i < 5; i++) await concluir(t, await exibicao(t, 'fim-premiado'))
    expect((await iniciar(t, 'fim-premiado')).status).toBe(429)
    await client.execute({
      sql: `UPDATE anuncios_premiados SET dia = ?, concluido_em = concluido_em - 86400000 WHERE user_id = 'ad-ontem'`,
      args: [ontem()],
    })
    expect((await iniciar(t, 'fim-premiado')).status).toBe(200)
  })
})

describe('teto global (2.000 por dia UTC)', () => {
  it('com o teto do dia cheio, ninguém começa: 429 teto_do_dia', async () => {
    const agora = Date.now()
    await client.execute({
      sql: `INSERT INTO anuncios_premiados (user_id, exibicao_id, espaco, dia, iniciado_em, concluido_em)
            SELECT 'massa-' || (g % 500), md5(g::text), 'fim-premiado', ?, ?, ?
            FROM generate_series(1, 2000) AS g`,
      args: [hoje(), agora, agora],
    })
    const t = await tokenAdulto('ad-global')
    const r = await iniciar(t, 'loja-seeds')
    expect(r.status).toBe(429)
    expect((await r.json()).code).toBe('teto_do_dia')
  })

  it('uma pendente iniciada antes do teto cheio não credita depois dele', async () => {
    const t = await tokenAdulto('ad-global-pendente')
    const id = await exibicao(t, 'loja-seeds')
    const agora = Date.now()
    await client.execute({
      sql: `INSERT INTO anuncios_premiados (user_id, exibicao_id, espaco, dia, iniciado_em, concluido_em)
            SELECT 'massa-' || (g % 500), md5(g::text), 'fim-premiado', ?, ?, ?
            FROM generate_series(1, 2000) AS g`,
      args: [hoje(), agora, agora],
    })
    const r = await concluir(t, id)
    expect(r.status).toBe(429)
    expect(await seedsDe('ad-global-pendente')).toBe(0)
  })
})

describe('nuvem-30: 30 min de nuvem somados à franquia do mês', () => {
  beforeEach(() => ativarTodosOsEspacos())

  it('aparece em GET /api/me/uso e vale na reserva de segundos', async () => {
    const t = await tokenAdulto('ad-nuvem')
    const uso0 = await (await s.get('/api/me/uso', t)).json()
    const teto0 = uso0.alivio.segundosDeAudio.teto
    expect(teto0).toBe(planos.FRANQUIA_DE_ALIVIO.sttSegundosMes)
    /* Antes: a franquia inteira + 1 s não cabe numa reserva. */
    expect((await quota.reservarSegundosDeStt('ad-nuvem', teto0 + 1, 'alivio')).cabe).toBe(false)

    const r = await concluir(t, await exibicao(t, 'nuvem-30'))
    expect(await r.json()).toMatchObject({ jaCreditado: false, recompensa: { tipo: 'nuvem', segundos: 1800 } })
    const uso1 = await (await s.get('/api/me/uso', t)).json()
    expect(uso1.alivio.segundosDeAudio.teto).toBe(teto0 + 1800)
    expect((await quota.reservarSegundosDeStt('ad-nuvem', teto0 + 1, 'alivio')).cabe).toBe(true)

    /* Repetir a conclusão não soma de novo. */
    await concluir(
      t,
      (await client.execute(`SELECT exibicao_id FROM anuncios_premiados WHERE user_id = 'ad-nuvem'`)).rows[0]
        .exibicao_id,
    )
    const uso2 = await (await s.get('/api/me/uso', t)).json()
    expect(uso2.alivio.segundosDeAudio.teto).toBe(teto0 + 1800)
  })

  it('exibição de nuvem iniciada e não concluída não soma nada', async () => {
    const t = await tokenAdulto('ad-nuvem-pendente')
    await exibicao(t, 'nuvem-30')
    const uso = await (await s.get('/api/me/uso', t)).json()
    expect(uso.alivio.segundosDeAudio.teto).toBe(planos.FRANQUIA_DE_ALIVIO.sttSegundosMes)
  })
})

describe('limpeza diária', () => {
  it('poda pendentes de mais de um dia e concluídas antes do mês anterior; o resto fica', async () => {
    const { limparBanco } = await s.load('../../server/lib/limpezaDiaria')
    const agora = Date.UTC(2026, 9, 21, 12) // 21/10/2026
    const dia = 86_400_000
    const linha = (id: string, d: string | null, iniciado: number, concluido: number | null) =>
      client.execute({
        sql: `INSERT INTO anuncios_premiados (user_id, exibicao_id, espaco, dia, iniciado_em, concluido_em)
              VALUES ('ad-poda', ?, 'nuvem-30', ?, ?, ?)`,
        args: [id, d, iniciado, concluido],
      })
    await linha('pendente-velha', null, agora - 2 * dia, null)
    await linha('pendente-nova', null, agora - 60_000, null)
    await linha('agosto', '2026-08-31', Date.UTC(2026, 7, 31), Date.UTC(2026, 7, 31))
    await linha('setembro', '2026-09-01', Date.UTC(2026, 8, 1), Date.UTC(2026, 8, 1))
    await linha('outubro', '2026-10-20', agora - dia, agora - dia)

    const r = await limparBanco({ agora })
    expect(r.premiadosPodados).toBe(2)
    const { rows } = await client.execute(
      `SELECT exibicao_id FROM anuncios_premiados WHERE user_id = 'ad-poda' ORDER BY exibicao_id`,
    )
    expect(rows.map((x) => x.exibicao_id)).toEqual(['outubro', 'pendente-nova', 'setembro'])
  })
})

describe('duração mínima (R33)', () => {
  it('concluir aos 5 s é 409 cedo_demais e não credita; aos 16 s credita', async () => {
    const t = await tokenAdulto('ad-cedo')
    const id = await exibicao(t, 'loja-seeds', false)
    await recuar(id, 5_000)
    const r = await concluir(t, id)
    expect(r.status).toBe(409)
    expect((await r.json()).code).toBe('cedo_demais')
    expect(await seedsDe('ad-cedo')).toBe(0)
    await recuar(id, 11_000)
    expect((await concluir(t, id)).status).toBe(200)
    expect(await seedsDe('ad-cedo')).toBe(15)
  })

  it('concluir logo depois de iniciar é 409', async () => {
    const t = await tokenAdulto('ad-cedo-ja')
    const r = await concluir(t, await exibicao(t, 'fim-premiado', false))
    expect(r.status).toBe(409)
    expect((await r.json()).code).toBe('cedo_demais')
  })
})

describe('plano sem anúncios', () => {
  it('pagante: 403 sem_anuncios no iniciar e no concluir', async () => {
    const { subscriptionsRepo } = await s.load('../../server/db/repositories/subscriptions')
    const t = await tokenAdulto('ad-pagante')
    const id = await exibicao(t, 'loja-seeds')
    await subscriptionsRepo.upsert('ad-pagante', { plan: 'premium', status: 'active' })
    const r = await iniciar(t, 'loja-seeds')
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('sem_anuncios')
    const r2 = await concluir(t, id)
    expect(r2.status).toBe(403)
    expect((await r2.json()).code).toBe('sem_anuncios')
    expect(await seedsDe('ad-pagante')).toBe(0)
  })

  it('no teste de 3 dias do Premium: 403 sem_anuncios', async () => {
    const { testesPremiumRepo } = await s.load('../../server/db/repositories/testesPremium')
    const t = await tokenAdulto('ad-em-teste')
    const agora = Date.now()
    await testesPremiumRepo.iniciar('ad-em-teste', 'marca-ad-em-teste', agora, agora + 3 * 86_400_000)
    const r = await iniciar(t, 'fim-premiado')
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('sem_anuncios')
  })
})

describe('nuvem-30 exige a nuvem do Grátis ligada', () => {
  beforeEach(() => ativarTodosOsEspacos())

  it('desligada: 409 alivio_desligado no iniciar e no concluir (a flag mudou entre os passos)', async () => {
    const t = await tokenAdulto('ad-nuvem-off')
    const id = await exibicao(t, 'nuvem-30')
    await ligarAlivio(false)
    const r = await iniciar(t, 'nuvem-30')
    expect(r.status).toBe(409)
    expect((await r.json()).code).toBe('alivio_desligado')
    const r2 = await concluir(t, id)
    expect(r2.status).toBe(409)
    expect((await r2.json()).code).toBe('alivio_desligado')
    const { rows } = await client.execute(
      `SELECT count(*)::int AS n FROM anuncios_premiados WHERE user_id = 'ad-nuvem-off' AND concluido_em IS NOT NULL`,
    )
    expect(rows[0].n).toBe(0)
    /* Os outros espaços não dependem dela. */
    expect((await iniciar(t, 'loja-seeds')).status).toBe(200)
  })

  it('no máximo 2 nuvem-30 por pessoa no dia: a terceira é 429 teto_do_dia; outro espaço segue', async () => {
    const t = await tokenAdulto('ad-nuvem-teto')
    for (let i = 0; i < 2; i++) expect((await concluir(t, await exibicao(t, 'nuvem-30'))).status).toBe(200)
    const r = await iniciar(t, 'nuvem-30')
    expect(r.status).toBe(429)
    expect((await r.json()).code).toBe('teto_do_dia')
    expect((await iniciar(t, 'fim-premiado')).status).toBe(200)
  })

  it('pendentes de nuvem não furam o teto de 2 na conclusão', async () => {
    const t = await tokenAdulto('ad-nuvem-pend')
    const ids = [await exibicao(t, 'nuvem-30'), await exibicao(t, 'nuvem-30'), await exibicao(t, 'nuvem-30')]
    const status = []
    for (const id of ids) status.push((await concluir(t, id)).status)
    expect(status).toEqual([200, 200, 429])
  })
})

describe('exibições pendentes', () => {
  it('com 3 pendentes nos últimos 10 min, a quarta não começa: 429 exibicoes_pendentes', async () => {
    const t = await tokenAdulto('ad-pendentes')
    const ids: string[] = []
    for (let i = 0; i < 3; i++) ids.push(await exibicao(t, 'fim-premiado'))
    const r = await iniciar(t, 'fim-premiado')
    expect(r.status).toBe(429)
    expect((await r.json()).code).toBe('exibicoes_pendentes')
    /* Concluir uma libera a vaga; pendentes de mais de 10 min (expiradas) não contam. */
    expect((await concluir(t, ids[0])).status).toBe(200)
    expect((await iniciar(t, 'fim-premiado')).status).toBe(200)
    for (const id of ids.slice(1)) await recuar(id, 10 * 60_000)
    expect((await iniciar(t, 'fim-premiado')).status).toBe(200)
  })
})

describe('só os espaços ativos (os que a interface monta)', () => {
  beforeEach(() => rota.definirEspacosAtivosParaTestes(null))

  it('nenhum está ativo: as Seeds saíram do app', () => {
    expect(premiado.ESPACOS_PREMIADOS_ATIVOS).toEqual([])
  })

  it('iniciar um espaço premiado inativo é 400 espaco_inativo, e nenhuma linha nasce', async () => {
    const t = await tokenAdulto('ad-inativo')
    for (const espaco of ['fim-premiado', 'loja-seeds', 'nuvem-30', 'tema-24h', 'ajuda-premiada']) {
      const r = await iniciar(t, espaco)
      expect(r.status).toBe(400)
      expect((await r.json()).code).toBe('espaco_inativo')
    }
    const { rows } = await client.execute(
      `SELECT count(*)::int AS n FROM anuncios_premiados WHERE user_id = 'ad-inativo'`,
    )
    expect(rows[0].n).toBe(0)
  })

  it('concluir uma exibição de espaço que deixou de ser ativo é 400 espaco_inativo, e não credita', async () => {
    const t = await tokenAdulto('ad-inativo-concluir')
    ativarTodosOsEspacos()
    const id = await exibicao(t, 'nuvem-30')
    rota.definirEspacosAtivosParaTestes(null)
    const r = await concluir(t, id)
    expect(r.status).toBe(400)
    expect((await r.json()).code).toBe('espaco_inativo')
    const { rows } = await client.execute(
      `SELECT count(*)::int AS n FROM anuncios_premiados WHERE user_id = 'ad-inativo-concluir' AND concluido_em IS NOT NULL`,
    )
    expect(rows[0].n).toBe(0)
  })

  it('a troca da lista é só de teste: em produção ela recusa', () => {
    const antes = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      expect(() => rota.definirEspacosAtivosParaTestes(premiado.ESPACOS_PREMIADOS)).toThrow()
    } finally {
      process.env.NODE_ENV = antes
    }
  })
})

describe('nuvem-30: teto do mês (10 por pessoa = 5 h)', () => {
  /* O RELÓGIO NO MEIO DO MÊS. As concluídas "do mês" vão para o dia 1; com o relógio real, no próprio dia 1 (UTC)
     elas eram também as DE HOJE e batiam nos tetos do dia (5 por pessoa, 2 de nuvem) — 429 onde o caso espera 200
     (falhou na CI em 01/12/2026). Com "hoje" no dia 15, o dia 1 é sempre outro dia do mesmo mês. */
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date('2026-11-15T12:00:00Z'))
    ativarTodosOsEspacos()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  /** `n` nuvem-30 concluídas pela pessoa no dia `dia` deste mês (ao meio-dia UTC dele). */
  async function nuvensConcluidas(sub: string, n: number, dia: string): Promise<void> {
    const em = Date.parse(`${dia}T12:00:00Z`)
    await client.execute({
      sql: `INSERT INTO anuncios_premiados (user_id, exibicao_id, espaco, dia, iniciado_em, concluido_em)
            SELECT ?, md5(? || g::text), 'nuvem-30', ?, ?, ?
            FROM generate_series(1, ?::int) AS g`,
      args: [sub, `${sub}:${dia}:`, dia, em, em, n],
    })
  }
  const primeiroDoMes = () => `${hoje().slice(0, 7)}-01`
  const mesPassado = () => {
    const d = new Date()
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 15)).toISOString().slice(0, 10)
  }

  it('com 10 no mês, a próxima não começa: 429 teto_do_mes; outro espaço segue', async () => {
    const t = await tokenAdulto('ad-nuvem-mes')
    await nuvensConcluidas('ad-nuvem-mes', 10, primeiroDoMes())
    const r = await iniciar(t, 'nuvem-30')
    expect(r.status).toBe(429)
    expect((await r.json()).code).toBe('teto_do_mes')
    expect((await iniciar(t, 'loja-seeds')).status).toBe(200)
  })

  it('uma pendente aberta antes do teto do mês não credita depois dele: 429 teto_do_mes', async () => {
    const t = await tokenAdulto('ad-nuvem-mes-pend')
    const id = await exibicao(t, 'nuvem-30')
    await nuvensConcluidas('ad-nuvem-mes-pend', 10, primeiroDoMes())
    const r = await concluir(t, id)
    expect(r.status).toBe(429)
    expect((await r.json()).code).toBe('teto_do_mes')
  })

  it('9 no mês ainda cabem; o mês passado não conta', async () => {
    const t = await tokenAdulto('ad-nuvem-mes-ok')
    await nuvensConcluidas('ad-nuvem-mes-ok', 9, primeiroDoMes())
    await nuvensConcluidas('ad-nuvem-mes-ok', 10, mesPassado())
    expect((await iniciar(t, 'nuvem-30')).status).toBe(200)
  })
})

describe('conta com menos de 3 dias', () => {
  it('iniciar é 403 conta_nova, e nenhuma linha nasce; com 3 dias, começa', async () => {
    const t = await s.tokenAdulto('ad-conta-nova')
    await contaCriadaHa('ad-conta-nova', 2)
    const r = await iniciar(t, 'loja-seeds')
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('conta_nova')
    const { rows } = await client.execute(
      `SELECT count(*)::int AS n FROM anuncios_premiados WHERE user_id = 'ad-conta-nova'`,
    )
    expect(rows[0].n).toBe(0)
    await contaCriadaHa('ad-conta-nova', 3.01)
    expect((await iniciar(t, 'loja-seeds')).status).toBe(200)
  })

  it('sem linha em users (idade da conta desconhecida): 403 conta_nova', async () => {
    const t = await s.tokenAdulto('ad-sem-conta')
    await client.execute(`DELETE FROM users WHERE id = 'ad-sem-conta'`)
    const r = await iniciar(t, 'fim-premiado')
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('conta_nova')
  })
})

describe('minutos-20: +20 min de Ao vivo no aparelho, atrás de `premiado_minutos` (economia de uso, 3.3)', () => {
  const ligarMinutos = (ligada: boolean) => flags.definirFlag('premiado_minutos', { habilitada: ligada }, 'teste')
  const minutosDoDia = (t: string) => s.get('/api/anuncios/premiado/minutos-do-dia', t)

  afterEach(async () => {
    await ligarMinutos(false)
  })

  it('a flag desligada: o espaço é 400 espaco_inativo e a leitura dos minutos é 404', async () => {
    await ligarMinutos(false)
    const t = await tokenAdulto('ad-min-off')
    const r = await iniciar(t, 'minutos-20')
    expect(r.status).toBe(400)
    expect((await r.json()).code).toBe('espaco_inativo')
    expect((await minutosDoDia(t)).status).toBe(404)
  })

  it('ligada: conclui, devolve 20 min, e o quarto do dia é 429 teto_do_dia', async () => {
    await ligarMinutos(true)
    const t = await tokenAdulto('ad-min-on')
    expect(await (await minutosDoDia(t)).json()).toEqual({ minutos: 0, exibicoes: 0, restantes: 3 })
    for (let i = 1; i <= 3; i++) {
      const r = await concluir(t, await exibicao(t, 'minutos-20'))
      expect(r.status, `exibição ${i}`).toBe(200)
      expect(await r.json()).toMatchObject({ espaco: 'minutos-20', recompensa: { tipo: 'minutos', minutos: 20 } })
    }
    expect(await (await minutosDoDia(t)).json()).toEqual({ minutos: 60, exibicoes: 3, restantes: 0 })
    const quarto = await iniciar(t, 'minutos-20')
    expect(quarto.status).toBe(429)
    expect((await quarto.json()).code).toBe('teto_do_dia')
    // Nenhuma Seed sai do minutos-20.
    expect(await seedsDe('ad-min-on')).toBe(0)
  })

  it('soma nos 5 premiados do dia: 3 de minutos + 2 do fim bastam, o sexto é recusado', async () => {
    await ligarMinutos(true)
    const t = await tokenAdulto('ad-min-cinco')
    for (let i = 0; i < 3; i++) expect((await concluir(t, await exibicao(t, 'minutos-20'))).status).toBe(200)
    for (let i = 0; i < 2; i++) expect((await concluir(t, await exibicao(t, 'fim-premiado'))).status).toBe(200)
    const r = await iniciar(t, 'fim-premiado')
    expect(r.status).toBe(429)
    expect((await r.json()).code).toBe('teto_do_dia')
  })

  it('o perfil protegido não ganha minutos: 403 perfil_protegido', async () => {
    await ligarMinutos(true)
    const t = await s.token('crianca-min')
    await s.put('/api/me/idade', { nascimento: nascidoHa(12) }, t)
    const r = await iniciar(t, 'minutos-20')
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('perfil_protegido')
  })

  it('a conta com menos de 3 dias não recebe (403 conta_nova), como o resto da recompensa', async () => {
    await ligarMinutos(true)
    const t = await s.tokenAdulto('ad-min-nova')
    await contaCriadaHa('ad-min-nova', 1)
    const r = await iniciar(t, 'minutos-20')
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('conta_nova')
  })

  it('nuvem-30 segue inativo mesmo com a flag dos minutos ligada', async () => {
    await ligarMinutos(true)
    const t = await tokenAdulto('ad-min-nuvem30')
    const r = await iniciar(t, 'nuvem-30')
    expect(r.status).toBe(400)
    expect((await r.json()).code).toBe('espaco_inativo')
  })

  describe('o balde do dia é o do FUSO GRAVADO da conta (decisão de 29/11/2026), não o UTC', () => {
    /** Um carimbo recente cujo dia no `fuso` e cujo dia UTC divergem em relação a `agora`, em UM dos dois sentidos. */
    async function carimboQueDivergeDoUtc(fuso: string) {
      const { diaNoFuso } = await s.load('../../src/core/learning/economia')
      const agora = Date.now()
      const utc = (t: number) => new Date(t).toISOString().slice(0, 10)
      for (let k = 1; k <= 96; k++) {
        const t = agora - k * 30 * 60_000
        const mesmoDiaNoFuso = diaNoFuso(t, fuso) === diaNoFuso(agora, fuso)
        const mesmoDiaUtc = utc(t) === utc(agora)
        if (mesmoDiaNoFuso !== mesmoDiaUtc) return { t, contaNoFuso: mesmoDiaNoFuso }
      }
      throw new Error('sem carimbo divergente')
    }

    it('conta pelos carimbos no dia do fuso: três de ontem (no fuso) não gastam o teto de hoje', async () => {
      await ligarMinutos(true)
      const t = await tokenAdulto('ad-min-fuso')
      const fuso = 'Pacific/Kiritimati'
      const { estadoDaContaRepo } = await s.load('../../server/db/repositories/estadoDaConta')
      await estadoDaContaRepo.gravarFuso('ad-min-fuso', fuso, Date.now() - 30 * 86_400_000, 0)
      const { t: carimbo, contaNoFuso } = await carimboQueDivergeDoUtc(fuso)
      for (let i = 0; i < 3; i++)
        await client.execute({
          sql: `INSERT INTO anuncios_premiados (user_id, exibicao_id, espaco, dia, iniciado_em, concluido_em)
                VALUES (?, ?, 'minutos-20', ?, ?, ?)`,
          args: [
            'ad-min-fuso',
            `f${i}`.padEnd(32, '0'),
            new Date(carimbo).toISOString().slice(0, 10),
            carimbo - 20_000,
            carimbo,
          ],
        })
      const lido = await (await minutosDoDia(t)).json()
      expect(lido.exibicoes).toBe(contaNoFuso ? 3 : 0)
      const r = await iniciar(t, 'minutos-20')
      expect(r.status).toBe(contaNoFuso ? 429 : 200)
    })
  })
})

/**
 * VERIFICAÇÃO HUMANA NO CONCLUIR (auditoria de segurança de 14/12/2026): o Ad Manager não tem SSV na web, então o
 * `concluir` exige um token do Turnstile da ação `premiado` quando o servidor tem `TURNSTILE_SECRET_KEY`. O siteverify
 * do Cloudflare é simulado aqui; o resto das requisições segue para o app.
 */
describe('verificação humana (Turnstile) no concluir', () => {
  const original = globalThis.fetch
  let respostaDoCloudflare: { status: number; corpo: unknown } | 'rede-caiu'
  let pedidosAoCloudflare: URLSearchParams[]

  beforeEach(() => {
    process.env.TURNSTILE_SECRET_KEY = 'segredo-de-teste'
    pedidosAoCloudflare = []
    respostaDoCloudflare = { status: 200, corpo: { success: true, action: 'premiado' } }
    vi.stubGlobal('fetch', async (url: unknown, init?: RequestInit) => {
      if (String(url).startsWith('https://challenges.cloudflare.com/')) {
        pedidosAoCloudflare.push(new URLSearchParams(String(init?.body ?? '')))
        if (respostaDoCloudflare === 'rede-caiu') throw new TypeError('fetch failed')
        return new Response(JSON.stringify(respostaDoCloudflare.corpo), { status: respostaDoCloudflare.status })
      }
      return original(url as RequestInfo, init)
    })
  })
  afterEach(() => {
    delete process.env.TURNSTILE_SECRET_KEY
    vi.unstubAllGlobals()
  })

  const concluirCom = (token: string, exibicaoId: string, turnstile?: string) =>
    s.post('/api/anuncios/premiado/concluir', turnstile ? { exibicaoId, turnstile } : { exibicaoId }, token)

  it('sem token: 403 verificacao_humana, nada é creditado e a vaga do IP não é gasta', async () => {
    const t = await tokenAdulto('ad-ts-sem')
    const id = await exibicao(t, 'loja-seeds')
    const r = await concluirCom(t, id)
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('verificacao_humana')
    expect(await seedsDe('ad-ts-sem')).toBe(0)
    expect(pedidosAoCloudflare).toHaveLength(0)
    const { rows } = await client.execute(`SELECT count(*)::int AS n FROM usage_counters WHERE metric = 'premiado:ip'`)
    expect(rows[0].n).toBe(0)
  })

  it('token válido da ação premiado: credita, e o servidor manda segredo, token e IP ao siteverify', async () => {
    const t = await tokenAdulto('ad-ts-ok')
    const id = await exibicao(t, 'loja-seeds')
    const r = await concluirCom(t, id, 'token-bom')
    expect(r.status).toBe(200)
    expect(await seedsDe('ad-ts-ok')).toBe(15)
    expect(pedidosAoCloudflare).toHaveLength(1)
    expect(pedidosAoCloudflare[0].get('secret')).toBe('segredo-de-teste')
    expect(pedidosAoCloudflare[0].get('response')).toBe('token-bom')
    expect(pedidosAoCloudflare[0].get('remoteip')).toBeTruthy()
  })

  it('token de outra ação (o captcha do convidado) não vale', async () => {
    respostaDoCloudflare = { status: 200, corpo: { success: true, action: '' } }
    const t = await tokenAdulto('ad-ts-acao')
    const id = await exibicao(t, 'loja-seeds')
    const r = await concluirCom(t, id, 'token-do-convidado')
    expect(r.status).toBe(403)
    expect(await seedsDe('ad-ts-acao')).toBe(0)
  })

  it('token recusado pelo Cloudflare (expirado ou já usado): 403, e a exibição pode concluir depois com outro', async () => {
    respostaDoCloudflare = { status: 200, corpo: { success: false, 'error-codes': ['timeout-or-duplicate'] } }
    const t = await tokenAdulto('ad-ts-dup')
    const id = await exibicao(t, 'loja-seeds')
    expect((await concluirCom(t, id, 'token-velho')).status).toBe(403)
    respostaDoCloudflare = { status: 200, corpo: { success: true, action: 'premiado' } }
    expect((await concluirCom(t, id, 'token-novo')).status).toBe(200)
    expect(await seedsDe('ad-ts-dup')).toBe(15)
  })

  it('Cloudflare fora do ar: 503 verificacao_indisponivel, sem creditar (fecha do lado seguro)', async () => {
    respostaDoCloudflare = 'rede-caiu'
    const t = await tokenAdulto('ad-ts-rede')
    const id = await exibicao(t, 'loja-seeds')
    const r = await concluirCom(t, id, 'token-bom')
    expect(r.status).toBe(503)
    expect((await r.json()).code).toBe('verificacao_indisponivel')
    expect(await seedsDe('ad-ts-rede')).toBe(0)
  })

  it('sem TURNSTILE_SECRET_KEY a verificação fica desligada e o concluir segue como antes', async () => {
    delete process.env.TURNSTILE_SECRET_KEY
    const t = await tokenAdulto('ad-ts-desligada')
    const id = await exibicao(t, 'loja-seeds')
    expect((await concluirCom(t, id)).status).toBe(200)
    expect(pedidosAoCloudflare).toHaveLength(0)
  })
})
