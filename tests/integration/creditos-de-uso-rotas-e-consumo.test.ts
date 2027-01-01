/**
 * OS CRÉDITOS DE USO POR HTTP E A ORDEM DE CONSUMO (openspec `economia-de-uso`, fase 3, tarefas 4.5 a 4.7 e 2.8), modo público:
 *
 * 1. Flag desligada (como nasce): todas as rotas respondem 404 e nada é gravado; `abrirConsumoDeNuvem` não existe.
 * 2. Ligada: só adulto (menor 403, sem idade 403), com Zod `strict`; compra sem Asaas configurado é 501 e não grava pedido;
 *    estornar pedido de outra conta é 404 (posse por user_id).
 * 3. A mesada do Plus entra uma vez por mês ao abrir o saldo; o Essencial não recebe.
 * 4. A ORDEM DE CONSUMO: franquia -> créditos (só com permissão e saldo) -> nível inferior -> aparelho, e a pergunta da permissão
 *    (uma vez, só para quem tem saldo); perfil protegido nunca entra.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../caracterizacao/_app'

describe('créditos de uso (modo público)', () => {
  let s: AppDeTeste
  let admin: string
  let repo: any
  let servico: any
  let contadores: any
  let quota: any
  let subs: any
  let estado: any

  const stubReq = (userId: string, nivel?: string) =>
    ({
      userId,
      requestId: `req-${userId}`,
      headers: {},
      header: (k: string) => (k.toLowerCase() === 'x-nivel-traducao' ? nivel : undefined),
    }) as any

  async function pagar(u: string, creditos: number, pay: string) {
    await repo.criarPedido(u, { sku: 'u60', creditos, valorCentavos: 690, forma: 'pix', providerPaymentId: pay })
    await repo.confirmarPedido(pay, 690)
  }

  /** Esgota a franquia total do mês do plano do usuário (o pool do STT). */
  async function esgotar(u: string, plano: string, matriz: 'atual' | 'v5' = 'atual') {
    const { definicaoDoPlano } = await s.load('../../src/core/planos')
    const cap = definicaoDoPlano(plano, matriz).quotas.sttSegundosMes
    await contadores.increment(u, quota.METRIC_STT_SEGUNDOS, await quota.janelaDaCota(u), cap)
  }

  beforeAll(async () => {
    s = await subirApp({ modo: 'publico' })
    ;({ usoCreditosRepo: repo } = await s.load('../../server/db/repositories/usoCreditos'))
    ;({ usageCountersRepo: contadores } = await s.load('../../server/db/repositories/usageCounters'))
    ;({ subscriptionsRepo: subs } = await s.load('../../server/db/repositories/subscriptions'))
    ;({ estadoDaContaRepo: estado } = await s.load('../../server/db/repositories/estadoDaConta'))
    servico = await s.load('../../server/lib/creditosDeUso')
    quota = await s.load('../../server/lib/usageQuota')
    const { usersRepo } = await s.load('../../server/db/repositories/users')
    admin = await s.tokenAdulto('cdu-admin', { aal: 'aal2' })
    expect((await s.get('/api/me', admin)).status).toBe(200)
    await usersRepo.setRole('cdu-admin', 'admin')
  })
  afterAll(async () => {
    await s.encerrar()
  })

  it('flag desligada: 404 nas três rotas e nenhum consumo', async () => {
    const t = await s.tokenAdulto('cdu-desligada')
    expect((await s.get('/api/billing/uso-creditos', t)).status).toBe(404)
    expect(
      (await s.post('/api/billing/uso-creditos/comprar', { reais: 10, nome: 'Ana Silva', cpfCnpj: '12345678909' }, t))
        .status,
    ).toBe(404)
    expect((await s.post('/api/billing/uso-creditos/estornar', { pedidoId: 'x'.repeat(12) }, t)).status).toBe(404)
    expect(
      await servico.abrirConsumoDeNuvem(stubReq('cdu-desligada'), 'cdu-desligada', {
        plano: 'essencial',
        emTeste: false,
        matriz: 'atual',
      }),
    ).toBeUndefined()
  })

  it('ligada: menor e conta sem idade recebem 403; adulto vê a tabela e saldo zerado, e compra sem plano', async () => {
    expect((await s.put('/api/admin/flags/creditos_de_uso', { habilitada: true }, admin)).status).toBe(200)
    const menor = await s.token('cdu-menor')
    expect((await s.get('/api/billing/uso-creditos', menor)).status).toBe(403)
    const adulto = await s.tokenAdulto('cdu-adulto')
    const r = await s.get('/api/billing/uso-creditos', adulto)
    expect(r.status).toBe(200)
    const j = (await r.json()) as any
    expect(j.tabela).toMatchObject({ minReais: 10, maxReais: 200, creditosPorReal: 10 })
    expect(j).toMatchObject({ podeComprar: true, gratis: true, emTeste: false, precoDoPlanoCentavos: null })
    expect(j.saldo).toEqual({ total: 0, comprado: 0, mesada: 0 })
    expect(j.permite).toBeNull()
  })

  it('compra: corpo estrito, créditos ditos pelo cliente, valor fora do intervalo e provedor não configurado não gravam pedido', async () => {
    const t = await s.tokenAdulto('cdu-compra')
    const base = { nome: 'Ana Silva', cpfCnpj: '12345678909' }
    for (const corpo of [
      { reais: 50, creditos: 9999 },
      { reais: 50, bonus: 30 },
      { reais: 50, valorCentavos: 100 },
      { sku: 'u60' },
      { reais: 19.9 },
      { reais: '50' },
    ])
      expect((await s.post('/api/billing/uso-creditos/comprar', { ...base, ...corpo }, t)).status).toBe(400)
    const r = await s.post('/api/billing/uso-creditos/comprar', { ...base, reais: 50, forma: 'pix' }, t)
    expect([501, 503]).toContain(r.status)
    expect(await repo.pedidosPagos('cdu-compra')).toEqual([])
  })

  it('estornar pedido de outra conta é 404; do próprio dentro do prazo e sem Asaas é 501 e nada muda', async () => {
    const dono = await s.tokenAdulto('cdu-est-dono')
    const outro = await s.tokenAdulto('cdu-est-outro')
    await pagar('cdu-est-dono', 60, 'pay_cdu_est')
    const [p] = await repo.pedidosPagos('cdu-est-dono')
    expect((await s.post('/api/billing/uso-creditos/estornar', { pedidoId: p.id }, outro)).status).toBe(404)
    const r = await s.post('/api/billing/uso-creditos/estornar', { pedidoId: p.id }, dono)
    expect(r.status).toBe(501)
    expect((await repo.saldo('cdu-est-dono')).total).toBe(60)
    const lista = (await (await s.get('/api/billing/uso-creditos', dono)).json()) as any
    expect(lista.estornaveis).toHaveLength(1)
    expect(lista.estornaveis[0]).toMatchObject({ pedidoId: p.id, creditos: 60, valorCentavos: 690 })
  })

  it('a mesada do Plus entra uma vez ao abrir o saldo; o Essencial não recebe', async () => {
    const plus = await s.tokenAdulto('cdu-plus')
    await subs.upsert('cdu-plus', {
      plan: 'plus',
      status: 'active',
      provider: 'asaas',
      currentPeriodEnd: Date.now() + 20 * 86_400_000,
    })
    await s.get('/api/billing/uso-creditos', plus)
    await s.get('/api/billing/uso-creditos', plus)
    expect(await repo.saldo('cdu-plus')).toMatchObject({ mesada: 60, comprado: 0 })

    const ess = await s.tokenAdulto('cdu-essencial')
    await subs.upsert('cdu-essencial', {
      plan: 'essencial',
      status: 'active',
      provider: 'asaas',
      currentPeriodEnd: Date.now() + 20 * 86_400_000,
    })
    await s.get('/api/billing/uso-creditos', ess)
    expect((await repo.saldo('cdu-essencial')).total).toBe(0)
  })

  describe('a ordem de consumo', () => {
    const abrir = (u: string, nivel?: string, plano = 'essencial', matriz: 'atual' | 'v5' = 'atual') =>
      servico.abrirConsumoDeNuvem(stubReq(u, nivel), u, { plano, emTeste: false, matriz })

    it('franquia sobrando: nada a fazer aqui (a cota total decide como sempre)', async () => {
      await s.tokenAdulto('cdu-c1')
      const c = await abrir('cdu-c1')
      expect(await c.reservar(30)).toBeNull()
    })

    it('franquia acabou sem permissão e com saldo: recusa e pede a permissão UMA vez; sem saldo, nem pergunta', async () => {
      await s.tokenAdulto('cdu-c2')
      await subs.upsert('cdu-c2', {
        plan: 'essencial',
        status: 'active',
        provider: 'asaas',
        currentPeriodEnd: Date.now() + 20 * 86_400_000,
      })
      await pagar('cdu-c2', 60, 'pay_cdu_c2')
      await esgotar('cdu-c2', 'essencial')
      const c = await abrir('cdu-c2')
      expect(await c.reservar(30)).toEqual({ tipo: 'recusa', perguntarPermissao: true })
      expect((await repo.saldo('cdu-c2')).total).toBe(60)

      await s.tokenAdulto('cdu-c2b')
      await subs.upsert('cdu-c2b', {
        plan: 'essencial',
        status: 'active',
        provider: 'asaas',
        currentPeriodEnd: Date.now() + 20 * 86_400_000,
      })
      await esgotar('cdu-c2b', 'essencial')
      expect(await (await abrir('cdu-c2b')).reservar(30)).toEqual({ tipo: 'recusa', perguntarPermissao: false })
    })

    it('permissão negada: não gasta; permissão dada: gasta, e a falha do provedor devolve', async () => {
      await s.tokenAdulto('cdu-c3')
      await subs.upsert('cdu-c3', {
        plan: 'essencial',
        status: 'active',
        provider: 'asaas',
        currentPeriodEnd: Date.now() + 20 * 86_400_000,
      })
      await pagar('cdu-c3', 60, 'pay_cdu_c3')
      await esgotar('cdu-c3', 'essencial')

      await estado.gravarPermissaoDeCreditos('cdu-c3', false, Date.now())
      expect(await (await abrir('cdu-c3')).reservar(60)).toEqual({ tipo: 'recusa', perguntarPermissao: false })
      expect((await repo.saldo('cdu-c3')).total).toBe(60)

      await estado.gravarPermissaoDeCreditos('cdu-c3', true, Date.now())
      const r = await (await abrir('cdu-c3')).reservar(60)
      expect(r).toMatchObject({ tipo: 'creditos', nivel: 'rapida' })
      expect((await repo.saldo('cdu-c3')).total).toBe(59)
      await r.estornar()
      expect((await repo.saldo('cdu-c3')).total).toBe(60)
    })

    it('cota total do mês recusou no meio do caminho: `cobrirRecusaDoMes` usa créditos com permissão', async () => {
      await s.tokenAdulto('cdu-c4')
      await subs.upsert('cdu-c4', {
        plan: 'essencial',
        status: 'active',
        provider: 'asaas',
        currentPeriodEnd: Date.now() + 20 * 86_400_000,
      })
      await pagar('cdu-c4', 60, 'pay_cdu_c4')
      await estado.gravarPermissaoDeCreditos('cdu-c4', true, Date.now())
      const r = await (await abrir('cdu-c4')).cobrirRecusaDoMes(120)
      expect(r).toMatchObject({ tipo: 'creditos' })
      expect((await repo.saldo('cdu-c4')).total).toBe(58)
    })

    it('o perfil protegido nunca entra na fila de créditos', async () => {
      await s.token('cdu-c5')
      await pagar('cdu-c5', 60, 'pay_cdu_c5')
      await estado.gravarPermissaoDeCreditos('cdu-c5', true, Date.now())
      await esgotar('cdu-c5', 'essencial')
      expect(await (await abrir('cdu-c5')).reservar(60)).toEqual({ tipo: 'recusa', perguntarPermissao: false })
      expect((await repo.saldo('cdu-c5')).total).toBe(60)
    })

    it('o x-request-id do cliente não vira id de gasto: repetir o mesmo id não sai de graça', async () => {
      const u = 'cdu-c6'
      await s.tokenAdulto(u)
      await subs.upsert(u, {
        plan: 'essencial',
        status: 'active',
        provider: 'asaas',
        currentPeriodEnd: Date.now() + 20 * 86_400_000,
      })
      await pagar(u, 60, 'pay_cdu_c6')
      await estado.gravarPermissaoDeCreditos(u, true, Date.now())
      await esgotar(u, 'essencial')
      // O mesmo requestId nas duas requisições (o cabeçalho é do cliente).
      const a = await (await abrir(u)).reservar(60)
      const b = await (await abrir(u)).reservar(60)
      expect(a).toMatchObject({ tipo: 'creditos' })
      expect(b).toMatchObject({ tipo: 'creditos' })
      expect((await repo.saldo(u)).total).toBe(58)
    })

    it('Grátis, convidado e alívio não têm ordem de consumo', async () => {
      expect(await abrir('cdu-g', undefined, 'free')).toBeUndefined()
      expect(await abrir('cdu-g', undefined, 'convidado')).toBeUndefined()
    })

    it('franquia por nível (v5): a nuance acabou, sem permissão cai na rápida; com permissão e saldo gasta créditos de nuance', async () => {
      const u = 'cdu-v5'
      await s.tokenAdulto(u)
      const { definicaoDoPlano } = await s.load('../../src/core/planos')
      const f = definicaoDoPlano('plus', 'v5').quotas.nuvemPorNivelSegundosMes
      const janela = await quota.janelaDaCota(u)
      await contadores.increment(u, 'nuvem_nivel_nuance', janela, f.nuance)

      const rebaixada = await abrir(u, 'nuance', 'plus', 'v5')
      const r1 = await rebaixada.reservar(60)
      expect(r1).toMatchObject({ tipo: 'franquia', nivel: 'rapida' })
      expect(await contadores.get(u, 'nuvem_nivel_rapida', janela)).toBe(60)
      await r1.estornar()
      expect(await contadores.get(u, 'nuvem_nivel_rapida', janela)).toBe(0)

      await pagar(u, 60, 'pay_cdu_v5')
      await estado.gravarPermissaoDeCreditos(u, true, Date.now())
      const r2 = await (await abrir(u, 'nuance', 'plus', 'v5')).reservar(60)
      expect(r2).toMatchObject({ tipo: 'creditos', nivel: 'nuance' })
      expect((await repo.saldo(u)).comprado).toBe(58)
    })
  })
})
