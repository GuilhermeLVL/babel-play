/**
 * A CORRIDA DO ÁUDIO DO CARTÃO (revisão de segurança da onda B, achado 9): `PUT /api/vocab/:id/audio` lia o tamanho antigo, reservava o
 * delta e gravava em passos separados, e `DELETE` liberava os bytes lidos sem conferir que foi ele quem limpou a linha. Duas chamadas
 * simultâneas no mesmo cartão reservavam duas vezes (o contador ficava acima do que a linha guarda, e a pessoa batia no teto com espaço
 * sobrando) ou liberavam duas vezes (o contador ficava abaixo, e o teto furava).
 *
 * A invariante conferida aqui: depois de qualquer mistura de PUT e DELETE no mesmo cartão, o contador de armazenamento da conta é
 * exatamente a base mais os bytes que a linha do cartão aponta, e o objeto no armazenamento é o da linha. O PGlite tem uma conexão só,
 * mas as instruções de duas requisições se intercalam entre os `await`: foi o bastante para reproduzir as duas corridas no código antigo.
 */
import { existsSync, mkdtempSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../caracterizacao/_app'

const ogg = (n: number) => Buffer.concat([Buffer.from('OggS'), Buffer.alloc(n - 4, 3)])
const cabecalhos = (t: string) => ({
  authorization: `Bearer ${t}`,
  'content-type': 'audio/ogg',
  'x-duracao-ms': '3300',
})

describe('áudio do cartão: PUT e DELETE simultâneos no mesmo cartão', () => {
  let s: AppDeTeste
  let dir: string
  let admin: string
  let usoDe: (u: string) => Promise<number>
  let ajustar: (u: string, d: number) => Promise<void>
  let vocabRepo: any

  const subir = (token: string, id: string, n: number) =>
    s.chamar('PUT', `/api/vocab/${id}/audio`, { raw: ogg(n), headers: cabecalhos(token) })
  const apagar = (token: string, id: string) => s.del(`/api/vocab/${id}/audio`, token)

  async function novoCartao(token: string, palavra: string): Promise<string> {
    const r = await s.post(
      '/api/vocab/bulk-add',
      {
        cards: [
          {
            word: palavra,
            back: `tradução de ${palavra}`,
            sentence: `We saw the ${palavra} from the window yesterday.`,
            srcLang: 'en',
            tgtLang: 'pt',
          },
        ],
      },
      token,
    )
    expect(r.status).toBe(200)
    const lista = (await (await s.get('/api/vocab', token)).json()) as Array<{ id: string; word: string }>
    return lista.find((c) => c.word === palavra)!.id
  }

  /** O contador bate com a linha, e o objeto (se houver) é o da linha. */
  async function conferir(userId: string, id: string, base: number) {
    const c = await vocabRepo.clipeDoCartao(userId, id)
    const naLinha = c?.chave ? (c.bytes ?? 0) : 0
    expect(await usoDe(userId), 'o contador precisa ser a base mais o que a linha aponta').toBe(base + naLinha)
    const objetos = readdirSync(dir).filter((n) => n.includes(id))
    if (c?.chave) {
      expect(objetos).toEqual([c.chave])
      expect(statSync(path.join(dir, c.chave)).size).toBe(naLinha)
    } else {
      expect(objetos).toEqual([])
    }
  }

  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'babel-clipe-corrida-'))
    process.env.AUDIO_DIR = dir
    process.env.FREE_STORAGE_MB = '1'
    s = await subirApp({ modo: 'publico' })
    const { usersRepo } = await s.load('../../server/db/repositories/users')
    ;({ vocabRepo } = await s.load('../../server/db/repositories/vocab'))
    const quota = await s.load('../../server/lib/storageQuota')
    usoDe = (u) => quota.usoDeArmazenamento(u)
    ajustar = (u, d) => quota.ajustarArmazenamento(u, d)
    admin = await s.tokenAdulto('cor-admin', { aal: 'aal2' })
    expect((await s.get('/api/me', admin)).status).toBe(200)
    await usersRepo.setRole('cor-admin', 'admin')
    expect((await s.put('/api/admin/flags/cartao_com_audio', { habilitada: true }, admin)).status).toBe(200)
  })
  afterAll(async () => {
    delete process.env.AUDIO_DIR
    delete process.env.FREE_STORAGE_MB
    await s.encerrar()
  })

  it('dois PUT simultâneos num cartão sem clipe não reservam duas vezes', async () => {
    const t = await s.tokenAdulto('cor-put-put')
    const id = await novoCartao(t, 'harbor')
    // Uma base acima de zero: o contador não pode se esconder atrás do piso de 0.
    await ajustar('cor-put-put', 10_000)
    const base = await usoDe('cor-put-put')
    const r = await Promise.all([subir(t, id, 3000), subir(t, id, 5000), subir(t, id, 4000)])
    // Quem perde a corrida pode receber 409 (a linha mudou): nunca 500, e pelo menos um grava.
    for (const x of r) expect([200, 409]).toContain(x.status)
    expect(r.some((x) => x.status === 200)).toBe(true)
    await conferir('cor-put-put', id, base)
  })

  it('dois DELETE simultâneos liberam os bytes uma vez só', async () => {
    const t = await s.tokenAdulto('cor-del-del')
    const id = await novoCartao(t, 'lantern')
    await ajustar('cor-del-del', 10_000)
    const base = await usoDe('cor-del-del')
    expect((await subir(t, id, 4000)).status).toBe(200)
    expect(await usoDe('cor-del-del')).toBe(base + 4000)
    const r = await Promise.all([apagar(t, id), apagar(t, id), apagar(t, id)])
    for (const x of r) expect([200, 404]).toContain(x.status)
    await conferir('cor-del-del', id, base)
  })

  it('PUT e DELETE simultâneos deixam contador, linha e objeto de acordo', async () => {
    const t = await s.tokenAdulto('cor-put-del')
    const id = await novoCartao(t, 'meadow')
    await ajustar('cor-put-del', 10_000)
    const base = await usoDe('cor-put-del')
    expect((await subir(t, id, 2000)).status).toBe(200)
    const r = await Promise.all([subir(t, id, 6000), apagar(t, id), subir(t, id, 1000), apagar(t, id)])
    for (const x of r) expect([200, 404, 409]).toContain(x.status)
    await conferir('cor-put-del', id, base)
  })

  it('trocar por um clipe menor devolve a diferença só depois de a linha mudar', async () => {
    const t = await s.tokenAdulto('cor-menor')
    const id = await novoCartao(t, 'valley')
    const base = await usoDe('cor-menor')
    expect((await subir(t, id, 5000)).status).toBe(200)
    const { armazenamentoDeMidia } = await s.load('../../server/routes/sessions')
    const store = armazenamentoDeMidia()
    const original = store.gravar.bind(store)
    store.gravar = async () => {
      throw new Error('disco cheio de mentira')
    }
    try {
      expect((await subir(t, id, 1000)).status).toBe(500)
    } finally {
      store.gravar = original
    }
    // A troca falhou: a linha segue com 5000 e a cota também (a diferença não foi devolvida antes da hora).
    expect((await vocabRepo.clipeDoCartao('cor-menor', id)).bytes).toBe(5000)
    expect(await usoDe('cor-menor')).toBe(base + 5000)
    expect(existsSync(path.join(dir, `clipe-${id}.ogg`))).toBe(true)
  })
})
