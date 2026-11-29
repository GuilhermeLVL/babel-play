/**
 * A FAMÍLIA (openspec `economia-de-uso`, tarefa 2.10; D6), pelo servidor DE VERDADE (`criarApp`), modo público, com JWT.
 *
 * Contratos:
 *  1. Atrás de `venda_familia`: desligada, as rotas respondem 404 `familia_indisponivel`.
 *  2. Só o adulto com o plano Família gere o grupo, e só menores cujo VÍNCULO ele aceitou (posse conferida em cada rota).
 *  3. Até 5 pessoas contando o responsável: o quinto menor (a sexta pessoa) é 409 `grupo_cheio`; menor de outro grupo, 409.
 *  4. O teto diário de nuvem do menor (padrão 30 min, de 0 a 120) vale na reserva de STT do dia, por cima do plano.
 *  5. O resumo semanal é AGREGADO: só números (e o nome que o responsável já conhece), nada de texto livre; o relato do
 *     aparelho recusa campo a mais (`strict`) e quem não está num grupo não grava nada.
 *  6. Apagar tudo de um menor: um toque, só o responsável vinculado, recusa com cobrança ativa, tira do grupo e apaga a conta.
 *  7. A conta do responsável que sai leva o grupo e as contagens dos menores.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { diaNoFuso } from '../../src/core/learning/economia'
import { type AppDeTeste, subirApp } from './_app'

let s: AppDeTeste
let flags: any
let vinculos: any
let subs: any
let quota: any
let familiaRepo: any
let contaRepo: any
let idadesRepo: any
let client: { execute: (q: string | { sql: string; args?: unknown[] }) => Promise<{ rows: any[] }> }

const F = '/api/responsavel/familia'

/** Um responsável ADULTO com o plano Família ativo. */
async function responsavelComFamilia(sub: string): Promise<string> {
  const t = await s.tokenAdulto(sub)
  await subs.upsert(sub, { plan: 'familia', status: 'active' })
  return t
}

/** Um menor com o vínculo ACEITO pelo responsável. */
async function menorVinculado(menor: string, responsavel: string): Promise<void> {
  await s.token(menor)
  const em = Date.now()
  await client.execute({
    sql: `INSERT INTO users (id, created_at, updated_at, role, status) VALUES (?, ?, ?, 'user', 'active') ON CONFLICT (id) DO NOTHING`,
    args: [menor, em, em],
  })
  const { token } = await vinculos.convidar(menor, 'mae@exemplo.com')
  const ok = await vinculos.aceitar(token, {
    responsavelUserId: responsavel,
    nomeDoResponsavel: 'Responsável',
    consentimento: null,
  })
  expect(ok).toBe(true)
}

const incluir = (t: string, menorId: string, extra: object = {}) => s.post(`${F}/menores`, { menorId, ...extra }, t)

beforeAll(async () => {
  s = await subirApp({ modo: 'publico' })
  flags = await s.load('../../server/lib/flags')
  vinculos = (await s.load('../../server/db/repositories/vinculos')).vinculosRepo
  subs = (await s.load('../../server/db/repositories/subscriptions')).subscriptionsRepo
  quota = await s.load('../../server/lib/usageQuota')
  familiaRepo = (await s.load('../../server/db/repositories/familia')).familiaRepo
  contaRepo = (await s.load('../../server/db/repositories/conta')).contaRepo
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

describe('as portas', () => {
  it('flag desligada: 404 familia_indisponivel em todas as rotas', async () => {
    const t = await responsavelComFamilia('fam-flag-off')
    await flags.definirFlag('venda_familia', { habilitada: false }, 'teste')
    for (const r of [
      await s.get(F, t),
      await s.post(`${F}/menores`, { menorId: 'x' }, t),
      await s.get(`${F}/resumo-semanal`, t),
      await s.post(`${F}/relato-do-dia`, { dia: '2026-11-20', aoVivoMin: 1, revisoes: 1, metas: 1 }, t),
    ]) {
      expect(r.status).toBe(404)
      expect((await r.json()).code).toBe('familia_indisponivel')
    }
  })

  it('sem o plano Família: 403 sem_plano_familia; sem token: 401', async () => {
    const t = await s.tokenAdulto('fam-sem-plano')
    // O resumo e a inclusão de menor AUMENTAM acesso e seguem exigindo o plano (o que REDUZ está em `familia-pool.test.ts`).
    const r = await s.get(`${F}/resumo-semanal`, t)
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('sem_plano_familia')
    expect((await s.get(F)).status).toBe(401)
  })

  it('menor (perfil protegido) não gere a Família, mesmo com o plano', async () => {
    const t = await s.token('fam-menor-gestor')
    await s.put('/api/me/idade', { nascimento: '2014-01-01' }, t)
    await subs.upsert('fam-menor-gestor', { plan: 'familia', status: 'active' })
    const r = await s.get(F, t)
    expect(r.status).toBe(403)
    expect((await r.json()).code).toBe('so_responsavel_adulto')
  })
})

describe('o grupo: até 5 pessoas contando o responsável', () => {
  it('só entra menor com vínculo aceito; quatro cabem, a sexta pessoa é 409 grupo_cheio', async () => {
    const t = await responsavelComFamilia('fam-mae')
    expect((await incluir(t, 'fam-sem-vinculo')).status).toBe(403)
    for (let i = 1; i <= 5; i++) await menorVinculado(`fam-filho-${i}`, 'fam-mae')
    for (let i = 1; i <= 4; i++) {
      const r = await incluir(t, `fam-filho-${i}`)
      expect(r.status, `menor ${i}`).toBe(201)
    }
    const quinto = await incluir(t, 'fam-filho-5')
    expect(quinto.status).toBe(409)
    expect((await quinto.json()).code).toBe('grupo_cheio')
    // Repetir quem já está é idempotente (200), e não conta de novo.
    expect((await incluir(t, 'fam-filho-1')).status).toBe(200)
    const grupo = await (await s.get(F, t)).json()
    expect(grupo).toMatchObject({ maxPessoas: 5, vagas: 0 })
    expect(grupo.menores).toHaveLength(4)
    expect(grupo.menores.every((m: { tetoNuvemMin: number }) => m.tetoNuvemMin === 30)).toBe(true)
  })

  it('inclusões simultâneas não furam o teto de 5 pessoas', async () => {
    const t = await responsavelComFamilia('fam-corrida')
    for (let i = 1; i <= 6; i++) await menorVinculado(`fam-corrida-${i}`, 'fam-corrida')
    const rs = await Promise.all([1, 2, 3, 4, 5, 6].map((i) => incluir(t, `fam-corrida-${i}`)))
    expect(rs.filter((r) => r.status === 201)).toHaveLength(4)
    expect(rs.filter((r) => r.status === 409)).toHaveLength(2)
  })

  it('o vínculo mudou de mãos: quem aceitou por último inclui; o antigo perde o menor', async () => {
    const t1 = await responsavelComFamilia('fam-pai-a')
    const t2 = await responsavelComFamilia('fam-pai-b')
    await menorVinculado('fam-compartilhado', 'fam-pai-a')
    expect((await incluir(t1, 'fam-compartilhado')).status).toBe(201)
    // Um convite novo, aceito pelo segundo responsável: o vínculo ATUAL passa a ser dele.
    const { token } = await vinculos.convidar('fam-compartilhado', 'pai-b@exemplo.com')
    await vinculos.aceitar(token, { responsavelUserId: 'fam-pai-b', nomeDoResponsavel: 'B', consentimento: null })
    expect(await vinculos.ehResponsavelDe('fam-pai-a', 'fam-compartilhado')).toBe(false)
    expect((await incluir(t2, 'fam-compartilhado')).status).toBe(201)
    expect((await (await s.get(F, t1)).json()).menores).toEqual([])
    expect((await (await s.get(F, t2)).json()).menores).toHaveLength(1)
  })

  it('o corpo é validado (Zod, strict): campo a mais e teto fora da faixa são 400', async () => {
    const t = await responsavelComFamilia('fam-zod')
    await menorVinculado('fam-zod-m', 'fam-zod')
    expect((await incluir(t, 'fam-zod-m', { admin: true })).status).toBe(400)
    expect((await incluir(t, 'fam-zod-m', { tetoNuvemMin: 121 })).status).toBe(400)
    expect((await incluir(t, 'fam-zod-m', { tetoNuvemMin: -1 })).status).toBe(400)
    expect((await incluir(t, 'fam-zod-m', { tetoNuvemMin: 1.5 })).status).toBe(400)
    expect((await s.post(`${F}/menores`, {}, t)).status).toBe(400)
  })
})

describe('o teto diário de nuvem do menor', () => {
  it('padrão 30 min, muda de 0 a 120, e só quem é o responsável muda', async () => {
    const t = await responsavelComFamilia('fam-teto')
    const outro = await responsavelComFamilia('fam-teto-outro')
    await menorVinculado('fam-teto-m', 'fam-teto')
    await incluir(t, 'fam-teto-m')
    expect((await s.patch(`${F}/menores/fam-teto-m`, { tetoNuvemMin: 45 }, t)).status).toBe(200)
    const grupo = await (await s.get(F, t)).json()
    expect(grupo.menores[0]).toMatchObject({ menorId: 'fam-teto-m', tetoNuvemMin: 45 })
    for (const ruim of [121, -5, 'muito']) {
      expect((await s.patch(`${F}/menores/fam-teto-m`, { tetoNuvemMin: ruim }, t)).status, String(ruim)).toBe(400)
    }
    // Outro responsável (com a Família, mas sem este menor): 404, sem dizer se existe.
    const alheio = await s.patch(`${F}/menores/fam-teto-m`, { tetoNuvemMin: 0 }, outro)
    expect(alheio.status).toBe(404)
    expect((await (await s.get(F, t)).json()).menores[0].tetoNuvemMin).toBe(45)
  })

  it('a reserva de STT do dia do menor para no teto (30 min), por cima do uso justo do plano', async () => {
    const t = await responsavelComFamilia('fam-reserva')
    await menorVinculado('fam-reserva-m', 'fam-reserva')
    await incluir(t, 'fam-reserva-m')
    await subs.upsert('fam-reserva-m', { plan: 'premium', status: 'active' })
    const a = await quota.reservarSegundosDeStt('fam-reserva-m', 1800)
    expect(a.cabe).toBe(true)
    const b = await quota.reservarSegundosDeStt('fam-reserva-m', 1)
    expect(b).toMatchObject({ cabe: false, recusa: 'dia' })
    // Subir o teto libera; com 0 nada passa.
    await s.patch(`${F}/menores/fam-reserva-m`, { tetoNuvemMin: 60 }, t)
    expect((await quota.reservarSegundosDeStt('fam-reserva-m', 600)).cabe).toBe(true)
    await s.patch(`${F}/menores/fam-reserva-m`, { tetoNuvemMin: 0 }, t)
    expect((await quota.reservarSegundosDeStt('fam-reserva-m', 1)).cabe).toBe(false)
  })

  it('quem não está em nenhum grupo segue só o uso justo do plano', async () => {
    await s.tokenAdulto('fam-solto')
    await subs.upsert('fam-solto', { plan: 'premium', status: 'active' })
    expect((await quota.reservarSegundosDeStt('fam-solto', 3600)).cabe).toBe(true)
  })
})

describe('o resumo semanal agregado', () => {
  it('só números e o nome; soma a semana fechada; ignora dias de fora', async () => {
    const t = await responsavelComFamilia('fam-resumo')
    await menorVinculado('fam-resumo-m', 'fam-resumo')
    await incluir(t, 'fam-resumo-m')
    const vazio = await (await s.get(`${F}/resumo-semanal`, t)).json()
    const { de, ate } = vazio.semana
    expect(de <= ate).toBe(true)
    const dia2 = new Date(Date.parse(`${de}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
    const fora = new Date(Date.parse(`${de}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
    await familiaRepo.relatar('fam-resumo-m', { dia: de, aoVivoMin: 90, revisoes: 40, metas: 1 }, 30)
    await familiaRepo.relatar('fam-resumo-m', { dia: dia2, aoVivoMin: 30, revisoes: 10, metas: 1 }, 30)
    await familiaRepo.relatar('fam-resumo-m', { dia: fora, aoVivoMin: 500, revisoes: 500, metas: 3 }, 30)
    const r = await (await s.get(`${F}/resumo-semanal`, t)).json()
    expect(r.menores).toHaveLength(1)
    expect(r.menores[0]).toEqual({
      menorId: 'fam-resumo-m',
      nome: null,
      aoVivoMin: 120,
      revisoes: 50,
      metasDoDia: 2,
      diasComRelato: 2,
    })
    // O PAYLOAD: só estas chaves, e nenhum valor de texto além do id e do nome.
    expect(Object.keys(r).sort()).toEqual(['menores', 'semana'])
    expect(Object.keys(r.menores[0]).sort()).toEqual(
      ['aoVivoMin', 'diasComRelato', 'menorId', 'metasDoDia', 'nome', 'revisoes'].sort(),
    )
    for (const [k, v] of Object.entries(r.menores[0])) {
      if (!['menorId', 'nome'].includes(k)) expect(typeof v, k).toBe('number')
    }
  })

  it('o relato do aparelho: só três números e a data; campo a mais é 400; fora do grupo é 204 e nada grava', async () => {
    const t = await responsavelComFamilia('fam-relato')
    await menorVinculado('fam-relato-m', 'fam-relato')
    await incluir(t, 'fam-relato-m')
    const tm = await s.token('fam-relato-m')
    /* O dia do SERVIDOR (o fuso gravado; sem ele, São Paulo), não o de UTC: entre 21h e meia-noite de Brasília eles diferem. */
    const hoje = diaNoFuso(Date.now(), 'America/Sao_Paulo')
    const bom = { dia: hoje, aoVivoMin: 20, revisoes: 12, metas: 1 }
    expect((await s.post(`${F}/relato-do-dia`, bom, tm)).status).toBe(204)
    for (const ruim of [
      { ...bom, transcricao: 'olá mundo' },
      { ...bom, aoVivoMin: 5000 },
      { ...bom, metas: 9 },
      { ...bom, dia: '2020-01-01' },
    ]) {
      expect((await s.post(`${F}/relato-do-dia`, ruim, tm)).status).toBe(400)
    }
    const { rows } = await client.execute(
      `SELECT ao_vivo_min, revisoes, metas FROM familia_atividade_dia WHERE user_id = 'fam-relato-m'`,
    )
    expect(rows).toHaveLength(1)
    expect(Number(rows[0].ao_vivo_min)).toBe(20)
    // Quem não está em grupo nenhum: 204 e nenhuma linha.
    const solto = await s.token('fam-relato-solto')
    expect((await s.post(`${F}/relato-do-dia`, bom, solto)).status).toBe(204)
    const n = await client.execute(
      `SELECT count(*)::int AS n FROM familia_atividade_dia WHERE user_id = 'fam-relato-solto'`,
    )
    expect(n.rows[0].n).toBe(0)
  })

  it('a tabela de atividade não tem coluna de texto', async () => {
    const { rows } = await client.execute(
      `SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'familia_atividade_dia'`,
    )
    const textuais = rows.filter((c) => c.data_type === 'text').map((c) => c.column_name)
    expect(textuais.sort()).toEqual(['dia', 'user_id'])
  })
})

describe('apagar tudo de um menor, com um toque', () => {
  it('exige confirmar:true, só o responsável do grupo, e apaga a conta e a linha do grupo', async () => {
    const t = await responsavelComFamilia('fam-apaga')
    const outro = await responsavelComFamilia('fam-apaga-outro')
    await menorVinculado('fam-apaga-m', 'fam-apaga')
    await incluir(t, 'fam-apaga-m')
    await familiaRepo.relatar(
      'fam-apaga-m',
      { dia: new Date().toISOString().slice(0, 10), aoVivoMin: 5, revisoes: 5, metas: 0 },
      30,
    )
    expect((await s.post(`${F}/menores/fam-apaga-m/apagar`, {}, t)).status).toBe(400)
    expect((await s.post(`${F}/menores/fam-apaga-m/apagar`, { confirmar: false }, t)).status).toBe(400)
    expect((await s.post(`${F}/menores/fam-apaga-m/apagar`, { confirmar: true }, outro)).status).toBe(404)
    const r = await s.post(`${F}/menores/fam-apaga-m/apagar`, { confirmar: true }, t)
    expect(r.status).toBe(200)
    expect((await r.json()).menores).toEqual([])
    for (const q of [
      `SELECT count(*)::int AS n FROM users WHERE id = 'fam-apaga-m'`,
      `SELECT count(*)::int AS n FROM familia_membros WHERE membro_user_id = 'fam-apaga-m'`,
      `SELECT count(*)::int AS n FROM familia_atividade_dia WHERE user_id = 'fam-apaga-m'`,
      `SELECT count(*)::int AS n FROM vinculos_de_responsavel WHERE user_id = 'fam-apaga-m'`,
    ]) {
      expect((await client.execute(q)).rows[0].n, q).toBe(0)
    }
  })

  it('recusa com cobrança ativa no provedor (409 assinatura_ativa) e nada é apagado', async () => {
    const t = await responsavelComFamilia('fam-apaga-cobr')
    await menorVinculado('fam-apaga-cobr-m', 'fam-apaga-cobr')
    await incluir(t, 'fam-apaga-cobr-m')
    await subs.upsert('fam-apaga-cobr-m', {
      plan: 'premium',
      status: 'active',
      provider: 'asaas',
      providerSubscriptionId: 'sub_familia_1',
    })
    const r = await s.post(`${F}/menores/fam-apaga-cobr-m/apagar`, { confirmar: true }, t)
    expect(r.status).toBe(409)
    expect((await r.json()).code).toBe('assinatura_ativa')
    expect((await client.execute(`SELECT count(*)::int AS n FROM users WHERE id = 'fam-apaga-cobr-m'`)).rows[0].n).toBe(
      1,
    )
  })

  it('tirar da Família não apaga a conta, mas apaga as contagens; o vínculo continua', async () => {
    const t = await responsavelComFamilia('fam-tira')
    await menorVinculado('fam-tira-m', 'fam-tira')
    await incluir(t, 'fam-tira-m')
    await familiaRepo.relatar(
      'fam-tira-m',
      { dia: new Date().toISOString().slice(0, 10), aoVivoMin: 5, revisoes: 5, metas: 0 },
      30,
    )
    expect((await s.del(`${F}/menores/fam-tira-m`, t)).status).toBe(200)
    expect(
      (await client.execute(`SELECT count(*)::int AS n FROM familia_atividade_dia WHERE user_id = 'fam-tira-m'`))
        .rows[0].n,
    ).toBe(0)
    expect(await vinculos.ehResponsavelDe('fam-tira', 'fam-tira-m')).toBe(true)
    expect((await s.del(`${F}/menores/fam-tira-m`, t)).status).toBe(404)
  })
})

describe('a conta que sai leva o grupo', () => {
  it('excluir o responsável apaga o grupo e as contagens dos menores; excluir o menor tira a linha dele', async () => {
    const t = await responsavelComFamilia('fam-sai')
    await menorVinculado('fam-sai-a', 'fam-sai')
    await menorVinculado('fam-sai-b', 'fam-sai')
    await incluir(t, 'fam-sai-a')
    await incluir(t, 'fam-sai-b')
    const dia = new Date().toISOString().slice(0, 10)
    await familiaRepo.relatar('fam-sai-a', { dia, aoVivoMin: 1, revisoes: 1, metas: 0 }, 30)
    await familiaRepo.relatar('fam-sai-b', { dia, aoVivoMin: 1, revisoes: 1, metas: 0 }, 30)
    await contaRepo.excluir('fam-sai-a')
    expect(
      (await client.execute(`SELECT count(*)::int AS n FROM familia_membros WHERE user_id = 'fam-sai'`)).rows[0].n,
    ).toBe(1)
    await contaRepo.excluir('fam-sai')
    expect(
      (await client.execute(`SELECT count(*)::int AS n FROM familia_membros WHERE user_id = 'fam-sai'`)).rows[0].n,
    ).toBe(0)
    expect(
      (
        await client.execute(
          `SELECT count(*)::int AS n FROM familia_atividade_dia WHERE user_id IN ('fam-sai-a','fam-sai-b')`,
        )
      ).rows[0].n,
    ).toBe(0)
  })
})

/* ─────────── revisão de segurança de 28/11/2026: a autoridade é reconferida (achado 4) e o teto vale em todo STT (achado 5) ─────────── */

describe('a autoridade do responsável é reconferida a cada ação', () => {
  const contaExiste = async (id: string) =>
    (await client.execute({ sql: 'SELECT count(*)::int AS n FROM users WHERE id = ?', args: [id] })).rows[0].n
  const noGrupo = async (id: string) =>
    (
      await client.execute({
        sql: 'SELECT count(*)::int AS n FROM familia_membros WHERE membro_user_id = ?',
        args: [id],
      })
    ).rows[0].n

  it('o alvo fez 18 anos: definir teto e apagar são 404 sem efeito, ele sai do grupo e o teto não vale mais', async () => {
    const t = await responsavelComFamilia('fam-18')
    await menorVinculado('fam-18-m', 'fam-18')
    // 17 anos ao entrar no grupo...
    const dezessete = new Date(Date.now() - 17.5 * 365.25 * 86_400_000).toISOString().slice(0, 10)
    expect(await idadesRepo.declarar('fam-18-m', dezessete)).toBe('gravada')
    expect((await incluir(t, 'fam-18-m', { tetoNuvemMin: 10 })).status).toBe(201)
    await subs.upsert('fam-18-m', { plan: 'premium', status: 'active' })
    expect((await quota.reservarSegundosDeStt('fam-18-m', 601)).cabe).toBe(false)
    // ...e o aniversário de 18 chegou (a mesma data, um ano antes: o relógio do teste não anda).
    const dezoito = new Date(Date.now() - 18.5 * 365.25 * 86_400_000).toISOString().slice(0, 10)
    await client.execute({
      sql: 'UPDATE idades_declaradas SET nascimento = ? WHERE user_id = ?',
      args: [dezoito, 'fam-18-m'],
    })
    const teto = await s.patch(`${F}/menores/fam-18-m`, { tetoNuvemMin: 0 }, t)
    expect(teto.status).toBe(404)
    const apagar = await s.post(`${F}/menores/fam-18-m/apagar`, { confirmar: true }, t)
    expect(apagar.status).toBe(404)
    expect(await contaExiste('fam-18-m')).toBe(1)
    expect(await noGrupo('fam-18-m')).toBe(0)
    // O teto de 10 min não vale mais: 20 min passam (só o uso justo do plano).
    expect((await quota.reservarSegundosDeStt('fam-18-m', 1200)).cabe).toBe(true)
  })

  it('o vínculo foi substituído: o responsável antigo não define teto nem apaga, e o menor sai do grupo dele', async () => {
    const t = await responsavelComFamilia('fam-velho')
    await responsavelComFamilia('fam-novo')
    await menorVinculado('fam-troca-m', 'fam-velho')
    expect((await incluir(t, 'fam-troca-m', { tetoNuvemMin: 10 })).status).toBe(201)
    const { token } = await vinculos.convidar('fam-troca-m', 'novo@exemplo.com')
    await vinculos.aceitar(token, { responsavelUserId: 'fam-novo', nomeDoResponsavel: 'Novo', consentimento: null })
    expect((await s.patch(`${F}/menores/fam-troca-m`, { tetoNuvemMin: 0 }, t)).status).toBe(404)
    expect((await s.post(`${F}/menores/fam-troca-m/apagar`, { confirmar: true }, t)).status).toBe(404)
    expect((await s.del(`${F}/menores/fam-troca-m`, t)).status).toBe(404)
    expect(await contaExiste('fam-troca-m')).toBe(1)
    expect(await noGrupo('fam-troca-m')).toBe(0)
    // Nem o teto antigo vale: o menor não está mais no grupo de ninguém.
    await subs.upsert('fam-troca-m', { plan: 'premium', status: 'active' })
    expect((await quota.reservarSegundosDeStt('fam-troca-m', 1200)).cabe).toBe(true)
  })

  it('o teto de quem saiu do grupo pelo vínculo trocado deixa de valer já na reserva (sem passar pelas rotas)', async () => {
    const t = await responsavelComFamilia('fam-velho2')
    await menorVinculado('fam-troca2-m', 'fam-velho2')
    expect((await incluir(t, 'fam-troca2-m', { tetoNuvemMin: 0 })).status).toBe(201)
    await subs.upsert('fam-troca2-m', { plan: 'premium', status: 'active' })
    expect((await quota.reservarSegundosDeStt('fam-troca2-m', 1)).cabe).toBe(false)
    const { token } = await vinculos.convidar('fam-troca2-m', 'novo2@exemplo.com')
    await vinculos.aceitar(token, { responsavelUserId: 'fam-novo2', nomeDoResponsavel: 'Novo', consentimento: null })
    expect((await quota.reservarSegundosDeStt('fam-troca2-m', 60)).cabe).toBe(true)
    expect(await noGrupo('fam-troca2-m')).toBe(0)
  })
})

describe('o relato do dia só grava com a Família em vigor', () => {
  it('o responsável perdeu o plano Família: o relato do menor é 204 e nada é gravado (o grupo fica)', async () => {
    const t = await responsavelComFamilia('fam-sem-plano-agora')
    await menorVinculado('fam-sem-plano-m', 'fam-sem-plano-agora')
    expect((await incluir(t, 'fam-sem-plano-m')).status).toBe(201)
    await subs.upsert('fam-sem-plano-agora', { plan: 'free', status: 'canceled', currentPeriodEnd: Date.now() - 1000 })
    const tm = await s.token('fam-sem-plano-m')
    const hoje = await quota.janelaDoDia('fam-sem-plano-m')
    expect((await s.post(`${F}/relato-do-dia`, { dia: hoje, aoVivoMin: 5, revisoes: 1, metas: 0 }, tm)).status).toBe(
      204,
    )
    const n = await client.execute(
      `SELECT count(*)::int AS n FROM familia_atividade_dia WHERE user_id = 'fam-sem-plano-m'`,
    )
    expect(n.rows[0].n).toBe(0)
    const g = await client.execute(
      `SELECT count(*)::int AS n FROM familia_membros WHERE membro_user_id = 'fam-sem-plano-m'`,
    )
    expect(g.rows[0].n).toBe(1)
  })
})

describe('o teto do dia do menor vale em todo caminho de STT', () => {
  it('ao vivo: para no teto, num contador do dia compartilhado com os trechos, que o resumo do responsável lê', async () => {
    const t = await responsavelComFamilia('fam-aovivo')
    await menorVinculado('fam-aovivo-m', 'fam-aovivo')
    expect((await incluir(t, 'fam-aovivo-m')).status).toBe(201) // 30 min
    await subs.upsert('fam-aovivo-m', { plan: 'aovivo', status: 'active' })
    const a = await quota.reservarSegundosDeStt('fam-aovivo-m', 1200, 'plano', 'aovivo')
    expect(a.cabe).toBe(true)
    // Os trechos dividem o MESMO dia: 10 min de trechos fecham os 30.
    expect((await quota.reservarSegundosDeStt('fam-aovivo-m', 600)).cabe).toBe(true)
    expect(await quota.reservarSegundosDeStt('fam-aovivo-m', 1, 'plano', 'aovivo')).toMatchObject({
      cabe: false,
      recusa: 'dia',
    })
    const grupo = await (await s.get(F, t)).json()
    expect(grupo.menores[0]).toMatchObject({ menorId: 'fam-aovivo-m', nuvemHojeMin: 30, nuvemRestanteHojeMin: 0 })
    // O estorno do ao vivo devolve o dia também.
    if (a.cabe) await quota.estornarSegundosDeStt('fam-aovivo-m', 1200, 'plano', a.dia, 'aovivo')
    expect((await quota.reservarSegundosDeStt('fam-aovivo-m', 600, 'plano', 'aovivo')).cabe).toBe(true)
  })

  it('ao vivo com teto 0: recusa direto, sem contar nada', async () => {
    const t = await responsavelComFamilia('fam-aovivo0')
    await menorVinculado('fam-aovivo0-m', 'fam-aovivo0')
    expect((await incluir(t, 'fam-aovivo0-m', { tetoNuvemMin: 0 })).status).toBe(201)
    await subs.upsert('fam-aovivo0-m', { plan: 'aovivo', status: 'active' })
    expect(await quota.reservarSegundosDeStt('fam-aovivo0-m', 1, 'plano', 'aovivo')).toMatchObject({
      cabe: false,
      recusa: 'dia',
    })
    const { rows } = await client.execute(
      `SELECT count(*)::int AS n FROM usage_counters WHERE user_id = 'fam-aovivo0-m'`,
    )
    expect(rows[0].n).toBe(0)
  })

  it('alívio (Grátis no aparelho fraco): também para no teto do menor', async () => {
    const t = await responsavelComFamilia('fam-alivio')
    await menorVinculado('fam-alivio-m', 'fam-alivio')
    expect((await incluir(t, 'fam-alivio-m', { tetoNuvemMin: 10 })).status).toBe(201)
    expect((await quota.reservarSegundosDeStt('fam-alivio-m', 600, 'alivio')).cabe).toBe(true)
    expect(await quota.reservarSegundosDeStt('fam-alivio-m', 1, 'alivio')).toMatchObject({ cabe: false, recusa: 'dia' })
  })

  it('fora da Família, o ao vivo não toca o contador do dia (como antes)', async () => {
    await s.tokenAdulto('fam-aovivo-solto')
    await subs.upsert('fam-aovivo-solto', { plan: 'aovivo', status: 'active' })
    expect(await quota.reservarSegundosDeStt('fam-aovivo-solto', 3600, 'plano', 'aovivo')).toEqual({
      cabe: true,
      dia: null,
    })
  })
})
