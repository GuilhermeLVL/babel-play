/**
 * AS REGRAS ESTÁTICAS DE DINHEIRO E COTA (revisão de segurança da onda A, 29/11/2026; `tests/seguranca/_regrasDeCobranca.ts`):
 *
 *  1. Devolução/estorno de cota no `finally` só com a MARCA de uma reserva confirmada (nunca a marca ligada antes da reserva).
 *  2. Nenhuma decisão de cobrança lê o `status` fora da transação que o altera.
 *
 * O servidor inteiro passa nas duas, e cada regra ACUSA a violação plantada (o mesmo desenho dos defeitos que a revisão achou:
 * a ordem de consumo do STT e o `confirmarPedido`/`devolverPedidoDoProvedor` dos créditos de uso).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { regraDaDevolucao, regraDoStatusNaTransacao } from './_regrasDeCobranca'

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n)
    if (statSync(p).isDirectory()) return n.startsWith('migrations') ? [] : arquivos(p)
    return p.endsWith('.ts') ? [p] : []
  })
}

describe('o servidor passa nas regras de cobrança', () => {
  const todos = arquivos('server')
  it('varre uma quantidade plausível de arquivos', () => {
    expect(todos.length).toBeGreaterThan(100)
  })
  it('nenhuma devolução sem reserva confirmada e nenhum status lido fora da transação', () => {
    const achados = todos.flatMap((f) => {
      const t = readFileSync(f, 'utf8')
      return [...regraDaDevolucao(t, f), ...regraDoStatusNaTransacao(t, f)].map((v) => `${f}:${v.linha} ${v.trecho}`)
    })
    expect([...new Set(achados)]).toEqual([])
  })
})

describe('regra 1: a devolução exige a marca de uma reserva confirmada', () => {
  const PLANTADA = `
    async function transcrever(u: string, n: number) {
      let reservaPendente = false
      let segundos = 0
      try {
        if (!(await reserveManagedCall(u))) return 402
        reservaPendente = true
        segundos = n
        const c = await consumo.reservar(segundos)
        if (c?.tipo === 'recusa') return 402
        const r = await reservarSegundosDeStt(u, segundos)
        if (r.cabe === false) return 402
        return 200
      } finally {
        if (reservaPendente) await refundManagedCall(u)
        if (segundos > 0) await estornarSegundosDeStt(u, segundos)
      }
    }`

  const CORRIGIDA = `
    async function transcrever(u: string, n: number) {
      let reservaPendente = false
      let segundos = 0
      try {
        if (!(await reserveManagedCall(u))) return 402
        reservaPendente = true
        const c = await consumo.reservar(n)
        if (c?.tipo === 'recusa') return 402
        const r = await reservarSegundosDeStt(u, n)
        if (r.cabe === true) segundos = n
        else return 402
        return 200
      } finally {
        if (reservaPendente) await refundManagedCall(u)
        if (segundos > 0) await estornarSegundosDeStt(u, segundos)
      }
    }`

  it('acusa a marca ligada antes da reserva que ela representa', () => {
    const v = regraDaDevolucao(PLANTADA)
    expect(v.length).toBeGreaterThan(0)
    expect(v[0].trecho).toContain('segundos = n')
  })

  it('aceita a marca ligada só com a reserva confirmada', () => {
    expect(regraDaDevolucao(CORRIGIDA)).toEqual([])
  })

  it('acusa a devolução incondicional no finally', () => {
    const v = regraDaDevolucao(`
      async function f(u: string) {
        try {
          await reserveManagedCall(u)
        } finally {
          await refundManagedCall(u)
        }
      }`)
    expect(v).toHaveLength(1)
    expect(v[0].trecho).toContain('devolução sem marca')
  })

  it('aceita a devolução no próprio objeto da reserva', () => {
    expect(
      regraDaDevolucao(`
        async function f(u: string) {
          let reserva: { estornar: () => Promise<void> } | null = null
          try {
            reserva = await reservarLlm(u, 10)
          } finally {
            await reserva?.estornar()
          }
        }`),
    ).toEqual([])
  })
})

describe('regra 2: a decisão de cobrança lê o status dentro da transação', () => {
  it('acusa o status lido antes da transação (o ramo decidido por leitura velha)', () => {
    const v = regraDoStatusNaTransacao(`
      import { pedidos } from '../schema'
      async function confirmar(id: string) {
        const achado = await ler(id)
        if (achado.status !== 'pendente') return 'nao-pendente'
        return emTransacao(async (tx) => {
          await tx.update(pedidos).set({ status: 'pago' }).where(eq(pedidos.status, 'pendente'))
          return 'ok'
        })
      }`)
    expect(v.map((x) => x.trecho)).toEqual(['status lido fora da transação: achado.status'])
  })

  it('acusa o status de um valor lido FORA mas usado DENTRO da transação', () => {
    const v = regraDoStatusNaTransacao(`
      async function devolver(id: string) {
        const achado = await ler(id)
        return emTransacao(async (tx) => {
          if (achado.status === 'pendente') return 'cancelado'
          return 'estornado'
        })
      }`)
    expect(v).toHaveLength(1)
  })

  it('aceita o status relido dentro da transação, e a coluna da tabela', () => {
    expect(
      regraDoStatusNaTransacao(`
        import { pedidos } from '../schema'
        async function devolver(id: string) {
          const achado = await ler(id)
          return emTransacao(async (tx) => {
            const atual = await relerTravado(tx, achado.id)
            if (atual.status === 'pendente') return 'cancelado'
            await tx.update(pedidos).set({ status: 'estornado' }).where(eq(pedidos.status, 'pago'))
            return 'estornado'
          })
        }`),
    ).toEqual([])
  })
})
