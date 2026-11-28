/**
 * `GET /api/anuncios/premiado/minutos-do-dia` (openspec `economia-de-uso`, 3.3): os minutos de Ao vivo ganhos hoje com o
 * premiado `minutos-20`. Só leitura, com as mesmas portas do premiado. O fluxo completo (iniciar, concluir, tetos) está em
 * `tests/integration/anuncios-premiado.test.ts`; aqui, a caracterização da rota.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from './_app'

let s: AppDeTeste
let flags: any

beforeAll(async () => {
  s = await subirApp({ modo: 'publico' })
  flags = await s.load('../../server/lib/flags')
})
afterAll(async () => {
  await s.encerrar()
})

describe('GET /api/anuncios/premiado/minutos-do-dia', () => {
  it('exige conta (401) e, com a flag `anuncios` desligada, é 404 anuncios_desligados', async () => {
    expect((await s.get('/api/anuncios/premiado/minutos-do-dia')).status).toBe(401)
    const r = await s.get('/api/anuncios/premiado/minutos-do-dia', await s.tokenAdulto('min-adulto'))
    expect(r.status).toBe(404)
    expect((await r.json()).code).toBe('anuncios_desligados')
  })

  it('com os anúncios ligados e `premiado_minutos` desligada, continua 404', async () => {
    await flags.definirFlag('anuncios', { habilitada: true }, 'teste')
    const r = await s.get('/api/anuncios/premiado/minutos-do-dia', await s.tokenAdulto('min-adulto-2'))
    expect(r.status).toBe(404)
  })

  it('ligadas as duas, o adulto vê 0 minutos e 3 restantes; o perfil protegido é 403', async () => {
    await flags.definirFlag('anuncios', { habilitada: true }, 'teste')
    await flags.definirFlag('premiado_minutos', { habilitada: true }, 'teste')
    const r = await s.get('/api/anuncios/premiado/minutos-do-dia', await s.tokenAdulto('min-adulto-3'))
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ minutos: 0, exibicoes: 0, restantes: 3 })
    const t = await s.token('min-crianca')
    await s.put('/api/me/idade', { nascimento: '2015-01-01' }, t)
    const m = await s.get('/api/anuncios/premiado/minutos-do-dia', t)
    expect(m.status).toBe(403)
    expect((await m.json()).code).toBe('perfil_protegido')
  })
})
