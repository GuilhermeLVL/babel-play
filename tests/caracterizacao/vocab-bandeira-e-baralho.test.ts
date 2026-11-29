/**
 * CARACTERIZAÇÃO — a bandeira do cartão (`PUT /api/vocab/:id/bandeira`, openspec `cartoes` 3.6, flag `estudo_revisao_v2`) e o
 * "mover" para um baralho pessoal (`POST /api/vocab/lote` com `acao: 'mover'`, 6.2b, flag `estudo_palavras_v2`):
 *
 * 1. com a flag desligada as duas rotas não existem (404) e nada muda;
 * 2. ligadas: a bandeira e o baralho pessoal voltam em `GET /api/vocab`, e a agenda do cartão NÃO muda;
 * 3. cartão de OUTRA conta dá o mesmo 404 de um id que não existe, e nada do pedido muda (tudo ou nada);
 * 4. valores fora da faixa e nome de baralho inválido: 400; `baralho: null` tira do baralho pessoal.
 */
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from './_app'

interface Cartao {
  id: string
  dueAt?: number | null
  box?: number | null
  bandeira?: number | null
  baralhoPessoal?: string | null
}

describe('bandeira e baralho pessoal', () => {
  let s: AppDeTeste
  let ana: string
  let bia: string
  let deAna: Cartao[]
  let deBia: Cartao[]

  const ler = async (token: string): Promise<Cartao[]> => (await (await s.get('/api/vocab', token)).json()) as Cartao[]
  const semear = async (token: string, palavras: string[]) => {
    const r = await s.post(
      '/api/vocab/bulk-add',
      {
        cards: palavras.map((word) => ({
          word,
          srcLang: 'en',
          back: `${word}-pt`,
          sentence: `I like the ${word} today.`,
        })),
      },
      token,
    )
    expect(r.status).toBe(200)
    return ler(token)
  }
  const ligar = async (chave: string, ligada: boolean) => {
    const { db } = await s.load<typeof import('../../server/db/db')>('../../server/db/db')
    const { invalidarCacheDeFlags } = await s.load<typeof import('../../server/lib/flags')>('../../server/lib/flags')
    await db.execute(sql`update flags set habilitada = ${ligada} where chave = ${chave}`)
    invalidarCacheDeFlags()
  }

  beforeAll(async () => {
    s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
    ana = await s.token('bandeira-ana')
    bia = await s.token('bandeira-bia')
    deAna = await semear(ana, ['harvest', 'garden', 'window'])
    deBia = await semear(bia, ['river'])
  })
  afterAll(async () => {
    await s.encerrar()
  })

  it('flags desligadas: 404 e nada muda', async () => {
    expect((await s.put(`/api/vocab/${deAna[0].id}/bandeira`, { bandeira: 3 }, ana)).status).toBe(404)
    expect(
      (await s.post('/api/vocab/lote', { acao: 'mover', ids: [deAna[0].id], baralho: 'Viagem' }, ana)).status,
    ).toBe(404)
    expect((await s.get('/api/vocab/baralhos-pessoais', ana)).status).toBe(404)
    const c = (await ler(ana)).find((x) => x.id === deAna[0].id)
    expect(c?.bandeira ?? null).toBeNull()
    expect(c?.baralhoPessoal ?? null).toBeNull()
  })

  it('bandeira ligada: põe, tira, valida, e a agenda não muda', async () => {
    await ligar('estudo_revisao_v2', true)
    const antes = (await ler(ana)).find((x) => x.id === deAna[0].id)!
    expect((await s.put(`/api/vocab/${deAna[0].id}/bandeira`, { bandeira: 3 }, ana)).status).toBe(200)
    const depois = (await ler(ana)).find((x) => x.id === deAna[0].id)!
    expect(depois.bandeira).toBe(3)
    expect([depois.dueAt, depois.box]).toEqual([antes.dueAt, antes.box])
    expect((await s.put(`/api/vocab/${deAna[0].id}/bandeira`, { bandeira: null }, ana)).status).toBe(200)
    expect((await ler(ana)).find((x) => x.id === deAna[0].id)?.bandeira ?? null).toBeNull()
    for (const ruim of [0, 8, 2.5, 'azul']) {
      expect((await s.put(`/api/vocab/${deAna[0].id}/bandeira`, { bandeira: ruim }, ana)).status).toBe(400)
    }
  })

  it('bandeira: cartão de outra conta e id inexistente dão o mesmo 404', async () => {
    const alheio = await s.put(`/api/vocab/${deBia[0].id}/bandeira`, { bandeira: 2 }, ana)
    const nenhum = await s.put('/api/vocab/nao-existe/bandeira', { bandeira: 2 }, ana)
    expect([alheio.status, nenhum.status]).toEqual([404, 404])
    expect((await ler(bia)).find((x) => x.id === deBia[0].id)?.bandeira ?? null).toBeNull()
  })

  it('mover ligado: põe num baralho pessoal, lista, e tira com null', async () => {
    await ligar('estudo_palavras_v2', true)
    const ids = [deAna[0].id, deAna[1].id]
    expect((await s.post('/api/vocab/lote', { acao: 'mover', ids, baralho: '  Viagem   2027 ' }, ana)).status).toBe(200)
    const lido = await ler(ana)
    expect(
      lido
        .filter((c) => c.baralhoPessoal === 'Viagem 2027')
        .map((c) => c.id)
        .sort(),
    ).toEqual([...ids].sort())
    const lista = (await (await s.get('/api/vocab/baralhos-pessoais', ana)).json()) as {
      baralhos: { nome: string; cartoes: number }[]
    }
    expect(lista.baralhos).toEqual([{ nome: 'Viagem 2027', cartoes: 2 }])
    expect((await s.post('/api/vocab/lote', { acao: 'mover', ids: [ids[0]], baralho: null }, ana)).status).toBe(200)
    expect((await ler(ana)).find((c) => c.id === ids[0])?.baralhoPessoal ?? null).toBeNull()
  })

  it('mover: nome inválido é 400 e id de outra conta é 404 sem mudar nada', async () => {
    expect((await s.post('/api/vocab/lote', { acao: 'mover', ids: [deAna[2].id], baralho: '   ' }, ana)).status).toBe(
      400,
    )
    expect(
      (await s.post('/api/vocab/lote', { acao: 'mover', ids: [deAna[2].id], baralho: 'x'.repeat(41) }, ana)).status,
    ).toBe(400)
    const r = await s.post('/api/vocab/lote', { acao: 'mover', ids: [deAna[2].id, deBia[0].id], baralho: 'Misto' }, ana)
    expect(r.status).toBe(404)
    expect((await ler(ana)).find((c) => c.id === deAna[2].id)?.baralhoPessoal ?? null).toBeNull()
    expect((await ler(bia)).find((c) => c.id === deBia[0].id)?.baralhoPessoal ?? null).toBeNull()
  })

  it('o baralho pessoal e a bandeira entram na exportação da conta', async () => {
    const exp = await (await s.get('/api/me/exportar', ana)).json()
    const cartoes = exp.dados.vocabCards as Array<{ baralhoPessoal?: string; baralho_pessoal?: string }>
    expect(cartoes.some((c) => (c.baralhoPessoal ?? c.baralho_pessoal) === 'Viagem 2027')).toBe(true)
  })
})
