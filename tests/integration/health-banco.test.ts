/**
 * O TIPO DO BANCO (`banco: 'pglite' | 'postgres'`) não sai mais no `/api/health` público (SEC-F0-3, auditoria F0).
 *
 * Ele entrou na Fase 1 da migração para o Postgres, para quem opera saber se o processo subiu no PGlite
 * embutido ou num Postgres de verdade. Só que o health é público, e o motor do banco é detalhe de infraestrutura
 * que um estranho não precisa saber. O campo foi para `GET /api/ops/saude`, que exige `OPS_SAUDE_TOKEN`.
 * O `versao` continua no health (o deploy confere o sha nele): risco aceito, ver
 * `openspec/changes/endurecimento-f0/proposal.md`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../caracterizacao/_app'

const TOKEN = 'token-de-teste-do-vigia-health-banco'
let s: AppDeTeste

beforeAll(async () => {
  process.env.OPS_SAUDE_TOKEN = TOKEN
  s = await subirApp({ modo: 'self-host' })
})
afterAll(async () => {
  delete process.env.OPS_SAUDE_TOKEN
  await s.encerrar()
})

describe('/api/health — sem detalhe de infraestrutura', () => {
  it('GET /api/health não diz o tipo de banco nem menciona journal_mode', async () => {
    const r = await s.get('/api/health')
    expect(r.status).toBe(200)
    const corpo = (await r.json()) as Record<string, unknown>
    expect(corpo).not.toHaveProperty('banco')
    expect(corpo).not.toHaveProperty('journal_mode')
    /* O deploy (`deploy-worker.yml`) e o staging automático conferem o sha neste campo: não pode sumir. */
    expect(typeof corpo.versao).toBe('string')
  })

  it('o corpo não carrega a URL nem o nome do motor do banco', async () => {
    const corpo = JSON.stringify(await (await s.get('/api/health')).json())
    expect(corpo).not.toMatch(/pglite|postgres|memory/)
  })

  it('o tipo do banco segue disponível para quem opera, atrás do OPS_SAUDE_TOKEN', async () => {
    expect((await s.get('/api/ops/saude')).status).toBe(401)
    const r = await s.chamar('GET', '/api/ops/saude', { headers: { authorization: `Bearer ${TOKEN}` } })
    expect(r.status).toBe(200)
    const corpo = (await r.json()) as { banco?: string }
    expect(corpo.banco).toBe(process.env.BANCO_DE_TESTE === 'postgres' ? 'postgres' : 'pglite')
  })
})
