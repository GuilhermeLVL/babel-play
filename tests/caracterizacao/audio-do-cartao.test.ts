/**
 * CARACTERIZAÇÃO — o clipe de áudio do cartão na conta (openspec `cartao-com-audio-do-trecho` 3.1), modo público.
 *
 * Contratos gravados (a FORMA da resposta, nunca valores):
 * 1. Flag `cartao_com_audio` DESLIGADA (como nasce): `PUT` e `GET /api/vocab/:id/audio` respondem 404 `recurso_indisponivel`.
 * 2. Ligada: o menor recebe 403 `perfil_protegido` antes de qualquer leitura de corpo; cartão alheio é 404 igual a cartão inexistente.
 * 3. O adulto sobe, lê e apaga o próprio clipe; o `DELETE` do clipe e o `DELETE` em lote valem também com a flag desligada.
 * A bateria completa (cota, tipo, cascata, exportação) está em `tests/integration/audio-do-cartao-conta.test.ts`.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, resposta, subirApp } from './_app'

const ogg = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(396, 3)])

describe('áudio do cartão na conta (modo público)', () => {
  let s: AppDeTeste
  let admin: string
  let vocabRepo: any

  const subir = (token: string, id: string) =>
    s.chamar('PUT', `/api/vocab/${id}/audio`, {
      raw: ogg,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'audio/ogg', 'x-duracao-ms': '3300' },
    })
  const cartao = async (userId: string, palavra: string) => {
    const r = await vocabRepo.bulkAdd(userId, [
      {
        word: palavra,
        srcLang: 'en',
        tgtLang: 'pt',
        back: `tradução de ${palavra}`,
        sentence: `We saw the ${palavra} yesterday.`,
      },
    ])
    return r.cards[0].id as string
  }
  const grava = (r: Response, arquivo: string) =>
    resposta(r).then((x) => expect(JSON.stringify(x, null, 2)).toMatchFileSnapshot(`__snapshots__/${arquivo}.json`))

  beforeAll(async () => {
    process.env.AUDIO_DIR = mkdtempSync(path.join(tmpdir(), 'babel-clipe-car-'))
    process.env.FREE_STORAGE_MB = '1'
    s = await subirApp({ modo: 'publico' })
    ;({ vocabRepo } = await s.load('../../server/db/repositories/vocab'))
    const { usersRepo } = await s.load('../../server/db/repositories/users')
    admin = await s.tokenAdulto('car-clp-admin', { aal: 'aal2' })
    expect((await s.get('/api/me', admin)).status).toBe(200)
    await usersRepo.setRole('car-clp-admin', 'admin')
  })
  afterAll(async () => {
    delete process.env.AUDIO_DIR
    delete process.env.FREE_STORAGE_MB
    await s.encerrar()
  })

  it('flag desligada: PUT e GET respondem 404 recurso_indisponivel', async () => {
    const t = await s.tokenAdulto('car-clp-desligada')
    const id = await cartao('car-clp-desligada', 'harbor')
    await grava(await subir(t, id), 'put.api.vocab.id.audio.404-flag')
    await grava(await s.get(`/api/vocab/${id}/audio`, t), 'get.api.vocab.id.audio.404-flag')
  })

  it('ligada: 403 para o perfil protegido, 404 para cartão alheio, 200 para o dono', async () => {
    expect((await s.put('/api/admin/flags/cartao_com_audio', { habilitada: true }, admin)).status).toBe(200)
    const { idadesRepo } = await s.load('../../server/db/repositories/idades')
    await idadesRepo.declarar('car-clp-menor', '2009-06-01')
    const menor = await s.token('car-clp-menor')
    const idDoMenor = await cartao('car-clp-menor', 'meadow')
    await grava(await subir(menor, idDoMenor), 'put.api.vocab.id.audio.403')
    await grava(await s.get(`/api/vocab/${idDoMenor}/audio`, menor), 'get.api.vocab.id.audio.403')

    const dono = await s.tokenAdulto('car-clp-dono')
    const outro = await s.tokenAdulto('car-clp-outro')
    const id = await cartao('car-clp-dono', 'orchard')
    await grava(await subir(outro, id), 'put.api.vocab.id.audio.404')
    await grava(await s.get(`/api/vocab/${id}/audio`, outro), 'get.api.vocab.id.audio.404')
    await grava(await subir(dono, id), 'put.api.vocab.id.audio')
    const lido = await s.get(`/api/vocab/${id}/audio`, dono)
    expect(lido.status).toBe(200)
    expect(lido.headers.get('cache-control')).toBe('private, no-store')
    await grava(await s.del(`/api/vocab/${id}/audio`, dono), 'delete.api.vocab.id.audio')
    await grava(await s.del('/api/vocab/audio', dono), 'delete.api.vocab.audio')
  })
})
