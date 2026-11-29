/**
 * A FAMÍLIA, PARTE 2 (openspec `economia-de-uso`, D4/D6 e tarefa 2.10 que ficou PULADA): o POOL de nuvem do grupo, o plano
 * HERDADO pelo menor e o que o responsável faz com o plano vencido (só o que REDUZ acesso). Servidor de verdade, modo público.
 *
 *  1. O menor do grupo (sem plano próprio) herda o plano Família do responsável: `resolverPlano` e as cotas dele.
 *  2. O mês de STT, tokens, voz e chamadas é UM SÓ, o do responsável: o que o menor gasta sai do contador do responsável.
 *  3. Plano do responsável vencido/cancelado: o menor não herda nada e volta ao Grátis.
 *  4. Menor com plano próprio não herda nem gasta do pool; quem não está em grupo nenhum não é afetado.
 *  5. Plano vencido: o responsável pode REDUZIR o teto e TIRAR o menor, e ver o grupo; não pode subir o teto nem incluir.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from './_app'

let s: AppDeTeste
let flags: any
let vinculos: any
let subs: any
let quota: any
let entitlements: any
let idadesRepo: any
let client: { execute: (q: string | { sql: string; args?: unknown[] }) => Promise<{ rows: any[] }> }

const F = '/api/responsavel/familia'

async function responsavelComFamilia(sub: string): Promise<string> {
  const t = await s.tokenAdulto(sub)
  await subs.upsert(sub, { plan: 'familia', status: 'active' })
  return t
}

async function menorNoGrupo(menor: string, responsavel: string, t: string): Promise<void> {
  await s.token(menor)
  const em = Date.now()
  await client.execute({
    sql: `INSERT INTO users (id, created_at, updated_at, role, status) VALUES (?, ?, ?, 'user', 'active') ON CONFLICT (id) DO NOTHING`,
    args: [menor, em, em],
  })
  const dezessete = new Date(Date.now() - 17.5 * 365.25 * 86_400_000).toISOString().slice(0, 10)
  await idadesRepo.declarar(menor, dezessete)
  const { token } = await vinculos.convidar(menor, 'mae@exemplo.com')
  expect(
    await vinculos.aceitar(token, {
      responsavelUserId: responsavel,
      nomeDoResponsavel: 'Responsável',
      consentimento: null,
    }),
  ).toBe(true)
  expect((await s.post(`${F}/menores`, { menorId: menor }, t)).status).toBe(201)
}

let contadores: any
const usado = (userId: string, metrica: string, janela: string): Promise<number> =>
  contadores.get(userId, metrica, janela)

beforeAll(async () => {
  s = await subirApp({ modo: 'publico' })
  flags = await s.load('../../server/lib/flags')
  vinculos = (await s.load('../../server/db/repositories/vinculos')).vinculosRepo
  subs = (await s.load('../../server/db/repositories/subscriptions')).subscriptionsRepo
  quota = await s.load('../../server/lib/usageQuota')
  entitlements = await s.load('../../server/lib/entitlements')
  contadores = (await s.load('../../server/db/repositories/usageCounters')).usageCountersRepo
  idadesRepo = (await s.load('../../server/db/repositories/idades')).idadesRepo
  const { clienteSql } = await import('../harness/clienteSql')
  client = clienteSql(await s.load('../../server/db/db'))
})
afterAll(async () => {
  await s.encerrar()
})
beforeEach(async () => {
  await flags.definirFlag('venda_familia', { habilitada: true }, 'teste')
})

describe('o plano herdado e o pool de nuvem do grupo', () => {
  it('o menor sem plano próprio herda a Família; fora do grupo segue Grátis', async () => {
    const t = await responsavelComFamilia('pool-resp-1')
    await menorNoGrupo('pool-m-1', 'pool-resp-1', t)
    await s.tokenAdulto('pool-solto')
    expect((await entitlements.resolverPlano('pool-m-1')).plano).toBe('familia')
    expect((await entitlements.getEntitlementsForUser('pool-m-1')).semAnuncios).toBe(true)
    expect((await entitlements.resolverPlano('pool-solto')).plano).toBe('free')
  })

  it('o mês de STT é um só: o que o menor gasta sai do contador do responsável', async () => {
    const t = await responsavelComFamilia('pool-resp-2')
    await menorNoGrupo('pool-m-2', 'pool-resp-2', t)
    await s.patch(`${F}/menores/pool-m-2`, { tetoNuvemMin: 120 }, t)
    const janela = await quota.janelaDaCota('pool-resp-2')
    expect((await quota.reservarSegundosDeStt('pool-m-2', 600)).cabe).toBe(true)
    expect(await usado('pool-resp-2', quota.METRIC_STT_SEGUNDOS, janela)).toBe(600)
    expect(await usado('pool-m-2', quota.METRIC_STT_SEGUNDOS, janela)).toBe(0)
    // O responsável também gasta do mesmo pote.
    expect((await quota.reservarSegundosDeStt('pool-resp-2', 100)).cabe).toBe(true)
    expect(await usado('pool-resp-2', quota.METRIC_STT_SEGUNDOS, janela)).toBe(700)
    // O estorno volta para o pool.
    await quota.estornarSegundosDeStt('pool-m-2', 600)
    expect(await usado('pool-resp-2', quota.METRIC_STT_SEGUNDOS, janela)).toBe(100)
  })

  it('o pool esgota para todos: com o mês cheio o menor é recusado (mes)', async () => {
    const t = await responsavelComFamilia('pool-resp-3')
    await menorNoGrupo('pool-m-3', 'pool-resp-3', t)
    await s.patch(`${F}/menores/pool-m-3`, { tetoNuvemMin: 120 }, t)
    const cap = quota.capSegundosParaPlano('familia', false, 'atual')
    const janela = await quota.janelaDaCota('pool-resp-3')
    expect(await contadores.reserve('pool-resp-3', quota.METRIC_STT_SEGUNDOS, janela, cap, cap)).toBe(true)
    expect(await quota.reservarSegundosDeStt('pool-m-3', 10)).toMatchObject({ cabe: false, recusa: 'mes' })
  })

  it('tokens, voz e chamadas também são do pool', async () => {
    const t = await responsavelComFamilia('pool-resp-4')
    await menorNoGrupo('pool-m-4', 'pool-resp-4', t)
    const janela = await quota.janelaDaCota('pool-resp-4')
    const dia = await quota.janelaDoDia('pool-m-4')
    const r = await quota.reservarTokensDeLlm('pool-m-4', 1000)
    expect(r.cabe).toBe(true)
    expect(await usado('pool-resp-4', quota.METRIC_LLM_TOKENS, janela)).toBe(1000)
    expect(await usado('pool-m-4', quota.METRIC_LLM_TOKENS, janela)).toBe(0)
    await quota.acertarTokensDeLlm('pool-m-4', 1000, 400, 'plano', r.dia ?? dia)
    expect(await usado('pool-resp-4', quota.METRIC_LLM_TOKENS, janela)).toBe(400)
    expect((await quota.reservarCaracteresDeVoz('pool-m-4', 50)).cabe).toBe(true)
    expect(await usado('pool-resp-4', quota.METRIC_TTS_CARACTERES, janela)).toBe(50)
    await quota.estornarCaracteresDeVoz('pool-m-4', 50, null)
    expect(await usado('pool-resp-4', quota.METRIC_TTS_CARACTERES, janela)).toBe(0)
    expect(await quota.reserveManagedCall('pool-m-4')).toBe(true)
    expect(await usado('pool-resp-4', quota.METRIC_MANAGED, janela)).toBe(1)
    await quota.refundManagedCall('pool-m-4')
    expect(await usado('pool-resp-4', quota.METRIC_MANAGED, janela)).toBe(0)
  })

  it('responsável com plano vencido: o menor não herda nada e volta ao Grátis', async () => {
    const t = await responsavelComFamilia('pool-resp-5')
    await menorNoGrupo('pool-m-5', 'pool-resp-5', t)
    await subs.upsert('pool-resp-5', { plan: 'free', status: 'canceled', currentPeriodEnd: Date.now() - 1000 })
    expect((await entitlements.resolverPlano('pool-m-5')).plano).toBe('free')
    expect((await quota.reservarSegundosDeStt('pool-m-5', 10)).cabe).toBe(false)
  })

  it('menor com plano próprio não herda nem gasta do pool', async () => {
    const t = await responsavelComFamilia('pool-resp-6')
    await menorNoGrupo('pool-m-6', 'pool-resp-6', t)
    await subs.upsert('pool-m-6', { plan: 'plus', status: 'active' })
    expect((await entitlements.resolverPlano('pool-m-6')).plano).toBe('plus')
    const janela = await quota.janelaDaCota('pool-resp-6')
    await quota.reservarSegundosDeStt('pool-m-6', 30)
    expect(await usado('pool-resp-6', quota.METRIC_STT_SEGUNDOS, janela)).toBe(0)
  })

  it('a herança vale só enquanto a autoridade vale: quem fez 18 anos sai do grupo e do pool', async () => {
    const t = await responsavelComFamilia('pool-resp-7')
    await menorNoGrupo('pool-m-7', 'pool-resp-7', t)
    expect((await entitlements.resolverPlano('pool-m-7')).plano).toBe('familia')
    const dezoito = new Date(Date.now() - 18.5 * 365.25 * 86_400_000).toISOString().slice(0, 10)
    await client.execute({
      sql: 'UPDATE idades_declaradas SET nascimento = ? WHERE user_id = ?',
      args: [dezoito, 'pool-m-7'],
    })
    expect((await entitlements.resolverPlano('pool-m-7')).plano).toBe('free')
  })
})

describe('plano vencido: o responsável só reduz acesso', () => {
  async function vencido(resp: string, menor: string): Promise<string> {
    const t = await responsavelComFamilia(resp)
    await menorNoGrupo(menor, resp, t)
    await subs.upsert(resp, { plan: 'free', status: 'canceled', currentPeriodEnd: Date.now() - 1000 })
    return t
  }

  it('vê o grupo (planoVigente: false), reduz o teto e tira o menor', async () => {
    const t = await vencido('ven-resp-1', 'ven-m-1')
    const g = await (await s.get(F, t)).json()
    expect(g.planoVigente).toBe(false)
    expect(g.menores).toHaveLength(1)
    expect((await s.patch(`${F}/menores/ven-m-1`, { tetoNuvemMin: 10 }, t)).status).toBe(200)
    expect((await s.patch(`${F}/menores/ven-m-1`, { tetoNuvemMin: 0 }, t)).status).toBe(200)
    expect((await s.del(`${F}/menores/ven-m-1`, t)).status).toBe(200)
    expect((await (await s.get(F, t)).json()).menores).toEqual([])
  })

  it('não sobe o teto, não inclui menor e não lê o resumo', async () => {
    const t = await vencido('ven-resp-2', 'ven-m-2')
    await s.patch(`${F}/menores/ven-m-2`, { tetoNuvemMin: 10 }, t)
    const sobe = await s.patch(`${F}/menores/ven-m-2`, { tetoNuvemMin: 60 }, t)
    expect(sobe.status).toBe(403)
    expect((await sobe.json()).code).toBe('sem_plano_familia')
    expect((await s.post(`${F}/menores`, { menorId: 'ven-m-2' }, t)).status).toBe(403)
    expect((await s.get(`${F}/resumo-semanal`, t)).status).toBe(403)
  })

  it('continua valendo a posse e a idade: outro responsável não mexe, e menor não gere', async () => {
    await vencido('ven-resp-3', 'ven-m-3')
    const outro = await s.tokenAdulto('ven-outro')
    expect((await s.patch(`${F}/menores/ven-m-3`, { tetoNuvemMin: 0 }, outro)).status).toBe(404)
    expect((await s.del(`${F}/menores/ven-m-3`, outro)).status).toBe(404)
    const menor = await s.token('ven-m-3')
    expect((await s.get(F, menor)).status).toBe(403)
  })
})
