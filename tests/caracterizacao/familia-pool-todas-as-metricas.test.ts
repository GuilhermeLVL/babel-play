/**
 * O POOL DA FAMÍLIA COBRE TODA MÉTRICA MENSAL DO PLANO E SÓ VALE COM `venda_familia` (revisão de segurança da onda A, 29/11/2026,
 * achado 5). Servidor de verdade, modo público.
 *
 * 1. ENUMERAÇÃO: cada cota mensal do plano `familia` (todo campo `*Mes` da matriz, mais o armazenamento e o teto em US$ da conta)
 *    tem uma sonda aqui, e a sonda prova que o que o menor herdeiro gasta cai na conta do RESPONSÁVEL. Um campo mensal novo na
 *    matriz sem sonda reprova o teste: antes, o menor herdava o plano e ganhava subcotas próprias (parceiro, assistente,
 *    escritas, explicações, ajustes, nível da nuvem, armazenamento, teto em US$), multiplicando o plano por pessoa.
 * 2. A HERANÇA inteira só vale com `venda_familia` ligada PARA O RESPONSÁVEL: desligada (ou ligada só para outra conta),
 *    ninguém herda, nem com o plano dado à mão pelo operador.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from './_app'

let s: AppDeTeste
let flags: any
let vinculos: any
let subs: any
let quota: any
let entitlements: any
let idadesRepo: any
let contadores: any
let estudo: any
let ajustes: any
let assistente: any
let parceiro: any
let creditos: any
let armazenamento: any
let tetoUsd: any
let planos: any
let client: { execute: (q: string | { sql: string; args?: unknown[] }) => Promise<{ rows: any[] }> }

const F = '/api/responsavel/familia'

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

/** Um responsável com a Família (na matriz pedida) e um menor no grupo, herdando. */
async function grupo(sufixo: string, matriz: 'atual' | 'v5' = 'atual'): Promise<{ dono: string; menor: string }> {
  const dono = `pm-resp-${sufixo}`
  const menor = `pm-menor-${sufixo}`
  const t = await s.tokenAdulto(dono)
  await subs.upsert(dono, { plan: 'familia', status: 'active', matrizDoPlano: matriz })
  await menorNoGrupo(menor, dono, t)
  await s.patch(`${F}/menores/${menor}`, { tetoNuvemMin: 120 }, t)
  expect((await entitlements.resolverPlano(menor)).plano).toBe('familia')
  return { dono, menor }
}

const noMes = async (conta: string, metrica: string) => contadores.get(conta, metrica, await quota.janelaDaCota(conta))

/** Confere que a métrica do mês subiu na conta do responsável e não na do menor. */
async function caiuNoDono(dono: string, menor: string, metrica: string, quanto: number): Promise<void> {
  expect(await noMes(dono, metrica)).toBe(quanto)
  expect(await noMes(menor, metrica)).toBe(0)
}

type Sonda = (g: { dono: string; menor: string }) => Promise<void>

/** Uma sonda por cota mensal do plano. A chave é o campo da matriz (`QuotasDoPlano`). */
const SONDAS: Record<string, { matriz?: 'atual' | 'v5'; sonda: Sonda }> = {
  chamadasMes: {
    sonda: async ({ dono, menor }) => {
      expect(await quota.reserveManagedCall(menor)).toBe(true)
      await caiuNoDono(dono, menor, quota.METRIC_MANAGED, 1)
    },
  },
  sttSegundosMes: {
    sonda: async ({ dono, menor }) => {
      expect((await quota.reservarSegundosDeStt(menor, 60)).cabe).toBe(true)
      await caiuNoDono(dono, menor, quota.METRIC_STT_SEGUNDOS, 60)
    },
  },
  sttAoVivoSegundosMes: {
    /* A Família não tem ao vivo (cota 0): a sonda prova que a devolução volta para o pool do responsável. */
    sonda: async ({ dono, menor }) => {
      await contadores.increment(dono, quota.METRIC_STT_AO_VIVO_SEGUNDOS, await quota.janelaDaCota(dono), 30)
      await quota.estornarSegundosDeStt(menor, 10, 'plano', null, 'aovivo')
      await caiuNoDono(dono, menor, quota.METRIC_STT_AO_VIVO_SEGUNDOS, 20)
    },
  },
  tokensMes: {
    sonda: async ({ dono, menor }) => {
      expect((await quota.reservarTokensDeLlm(menor, 500)).cabe).toBe(true)
      await caiuNoDono(dono, menor, quota.METRIC_LLM_TOKENS, 500)
    },
  },
  vozCaracteresMes: {
    sonda: async ({ dono, menor }) => {
      expect((await quota.reservarCaracteresDeVoz(menor, 50)).cabe).toBe(true)
      await caiuNoDono(dono, menor, quota.METRIC_TTS_CARACTERES, 50)
    },
  },
  explicacoesMes: {
    sonda: async ({ dono, menor }) => {
      const r = await estudo.reservarUsoDeEstudo(menor, 'familia', 'explicacao')
      expect(r.ok).toBe(true)
      await caiuNoDono(dono, menor, estudo.METRIC_EXPLICACOES_MES, 1)
      await estudo.estornarUsoDeEstudo(menor, r)
      await caiuNoDono(dono, menor, estudo.METRIC_EXPLICACOES_MES, 0)
    },
  },
  resumosMes: {
    sonda: async ({ dono, menor }) => {
      expect((await estudo.reservarUsoDeEstudo(menor, 'familia', 'resumo')).ok).toBe(true)
      await caiuNoDono(dono, menor, estudo.METRIC_RESUMOS_MES, 1)
    },
  },
  escritasMes: {
    sonda: async ({ dono, menor }) => {
      const r = await estudo.reservarEscrita(menor, 'familia', false)
      expect(r.ok).toBe(true)
      await caiuNoDono(dono, menor, estudo.METRIC_ESCRITAS_MES, 1)
      await estudo.estornarUsoDeEstudo(menor, r)
      await caiuNoDono(dono, menor, estudo.METRIC_ESCRITAS_MES, 0)
    },
  },
  ajustesDeNivelMes: {
    sonda: async ({ dono, menor }) => {
      expect((await ajustes.reservarAjusteDeNivel(menor, 'familia', false, 'nivel')).ok).toBe(true)
      await caiuNoDono(dono, menor, ajustes.METRIC_AJUSTES_NIVEL_MES, 1)
    },
  },
  ajustesDeCapituloMes: {
    sonda: async ({ dono, menor }) => {
      expect((await ajustes.reservarAjusteDeNivel(menor, 'familia', false, 'capitulo-inicio')).ok).toBe(true)
      await caiuNoDono(dono, menor, ajustes.METRIC_AJUSTES_CAPITULO_MES, 1)
    },
  },
  assistenteTokensMes: {
    sonda: async ({ dono, menor }) => {
      const r = await assistente.reservarTokensDoAssistente(menor, 'familia', 300)
      expect(r).not.toBeNull()
      await caiuNoDono(dono, menor, assistente.METRIC_ASSISTENTE_TOKENS_MES, 300)
      await assistente.acertarTokensDoAssistente(menor, r, 100)
      await caiuNoDono(dono, menor, assistente.METRIC_ASSISTENTE_TOKENS_MES, 100)
    },
  },
  parceiroTokensMes: {
    sonda: async ({ dono, menor }) => {
      const r = await parceiro.reservarTokensDoParceiro(menor, 'familia', 300)
      expect(r).not.toBeNull()
      await caiuNoDono(dono, menor, parceiro.METRIC_PARCEIRO_TOKENS_MES, 300)
      await parceiro.acertarTokensDoParceiro(menor, r, 0)
      await caiuNoDono(dono, menor, parceiro.METRIC_PARCEIRO_TOKENS_MES, 0)
    },
  },
  nuvemPorNivelSegundosMes: {
    matriz: 'v5',
    sonda: async ({ dono, menor }) => {
      const req = {
        userId: menor,
        requestId: 'r',
        headers: {},
        header: (k: string) => (k.toLowerCase() === 'x-nivel-traducao' ? 'nuance' : undefined),
      } as any
      const consumo = await creditos.abrirConsumoDeNuvem(req, menor, { plano: 'familia', emTeste: false, matriz: 'v5' })
      const r = await consumo.reservar(60)
      expect(r).toMatchObject({ tipo: 'franquia', nivel: 'nuance' })
      await caiuNoDono(dono, menor, 'nuvem_nivel_nuance', 60)
      await r.estornar()
      await caiuNoDono(dono, menor, 'nuvem_nivel_nuance', 0)
    },
  },
}

/** O que não é campo `*Mes` mas é teto da conta no mês (ou estoque): também do pool. */
const SONDAS_DA_CONTA: Record<string, Sonda> = {
  armazenamentoMb: async ({ dono, menor }) => {
    const cap = armazenamento.capDeArmazenamento('familia')
    expect((await armazenamento.reservarArmazenamento(dono, cap - 1000)).ok).toBe(true)
    // O pool está quase cheio: o menor não ganha 500 MB só dele.
    const r = await armazenamento.reservarArmazenamento(menor, 5000)
    expect(r).toMatchObject({ ok: false, motivo: 'usuario' })
    expect((await armazenamento.reservarArmazenamento(menor, 500)).ok).toBe(true)
    // E o responsável também vê o que o menor guardou.
    expect((await armazenamento.reservarArmazenamento(dono, 600)).ok).toBe(false)
  },
  tetoUsdDaConta: async ({ dono, menor }) => {
    process.env.TETO_USD_MES_FAMILIA = '1'
    try {
      await tetoUsd.registrarGastoDaConta(menor, 'familia', 0.4)
      expect(
        await contadores.get(dono, tetoUsd.METRIC_CONTA_GASTO_MICRO_USD, new Date().toISOString().slice(0, 7)),
      ).toBe(400_000)
      await tetoUsd.registrarGastoDaConta(dono, 'familia', 0.7)
      expect((await tetoUsd.conferirTetoUsdDaConta(menor, 'familia')).ok).toBe(false)
    } finally {
      delete process.env.TETO_USD_MES_FAMILIA
    }
  },
}

beforeAll(async () => {
  s = await subirApp({ modo: 'publico' })
  flags = await s.load('../../server/lib/flags')
  vinculos = (await s.load('../../server/db/repositories/vinculos')).vinculosRepo
  subs = (await s.load('../../server/db/repositories/subscriptions')).subscriptionsRepo
  quota = await s.load('../../server/lib/usageQuota')
  entitlements = await s.load('../../server/lib/entitlements')
  contadores = (await s.load('../../server/db/repositories/usageCounters')).usageCountersRepo
  idadesRepo = (await s.load('../../server/db/repositories/idades')).idadesRepo
  estudo = await s.load('../../server/lib/iaDeEstudo')
  ajustes = await s.load('../../server/lib/ajustesDeNivel')
  assistente = await s.load('../../server/lib/assistenteAoVivo')
  parceiro = await s.load('../../server/lib/parceiroDeLeitura')
  creditos = await s.load('../../server/lib/creditosDeUso')
  armazenamento = await s.load('../../server/lib/storageQuota')
  tetoUsd = await s.load('../../server/lib/tetoUsdDaConta')
  planos = await s.load('../../src/core/planos')
  const { clienteSql } = await import('../harness/clienteSql')
  client = clienteSql(await s.load('../../server/db/db'))
})
afterAll(async () => {
  await s.encerrar()
})
beforeEach(async () => {
  await flags.definirFlag('venda_familia', { habilitada: true, regras: {} }, 'teste')
  await flags.definirFlag('creditos_de_uso', { habilitada: true }, 'teste')
})
afterEach(async () => {
  await flags.definirFlag('creditos_de_uso', { habilitada: false }, 'teste')
})

describe('toda métrica mensal do plano Família cai no pool do responsável', () => {
  it('cada campo mensal da matriz tem sonda (campo novo sem sonda reprova)', () => {
    for (const matriz of ['atual', 'v5'] as const) {
      const quotas = planos.definicaoDoPlano('familia', matriz).quotas
      const mensais = Object.keys(quotas).filter((k) => k.endsWith('Mes'))
      expect(mensais.length).toBeGreaterThan(10)
      for (const k of mensais) expect(Object.keys(SONDAS), `cota mensal sem sonda: ${k}`).toContain(k)
      expect(Object.keys(SONDAS_DA_CONTA)).toContain('armazenamentoMb')
      expect(Object.keys(quotas)).toContain('armazenamentoMb')
    }
  })

  for (const [campo, { matriz, sonda }] of Object.entries(SONDAS)) {
    it(`${campo}: o menor gasta do pool do responsável`, async () => {
      await sonda(await grupo(campo, matriz ?? 'atual'))
    })
  }
  for (const [campo, sonda] of Object.entries(SONDAS_DA_CONTA)) {
    it(`${campo}: o menor conta na conta do responsável`, async () => {
      await sonda(await grupo(campo))
    })
  }
})

describe('a herança só vale com venda_familia ligada para o responsável', () => {
  it('flag desligada: ninguém herda (nem o plano dado à mão), e o menor não gasta do pool', async () => {
    const { dono, menor } = await grupo('flag-off')
    await flags.definirFlag('venda_familia', { habilitada: false }, 'teste')
    expect((await entitlements.resolverPlano(menor)).plano).toBe('free')
    expect(await entitlements.contaDoPool(menor)).toBe(menor)
    // O responsável segue com o plano dele (concessão manual sem período).
    expect((await entitlements.resolverPlano(dono)).plano).toBe('familia')
  })

  it('flag ligada só para outra conta: o menor deste responsável não herda', async () => {
    const { menor } = await grupo('flag-outro')
    await flags.definirFlag(
      'venda_familia',
      { habilitada: true, regras: { ids: ['outra-conta'], percentual: 0 } },
      'teste',
    )
    expect((await entitlements.resolverPlano(menor)).plano).toBe('free')
  })

  it('flag ligada para o responsável (por id): o menor herda', async () => {
    const { dono, menor } = await grupo('flag-dono')
    await flags.definirFlag('venda_familia', { habilitada: true, regras: { ids: [dono], percentual: 0 } }, 'teste')
    expect((await entitlements.resolverPlano(menor)).plano).toBe('familia')
  })
})
