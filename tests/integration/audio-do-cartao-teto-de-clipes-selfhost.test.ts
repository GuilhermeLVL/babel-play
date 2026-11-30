/**
 * O TETO DE CLIPES POR CONTA (achado de segurança na revisão do `PUT /api/vocab/:id/audio`):
 *
 * (Par do modo self-host de `audio-do-cartao-teto-de-clipes.test.ts`: dois modos = dois arquivos.)
 * 1. Envios simultâneos em cartões DIFERENTES não passam do teto: a conferência vale sob a trava do usuário, onde a troca acontece.
 * 2. `audio_bytes` é SEMPRE o tamanho real do clipe; o que foi reservado na cota fica em `audio_reservado`. Em plano sem teto de
 *    armazenamento (self-host) nada é reservado, mas o teto de clipes por conta continua valendo.
 * 3. A devolução da cota usa o valor reservado, nunca o tamanho real.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../caracterizacao/_app'

const ogg = (n: number) => Buffer.concat([Buffer.from('OggS'), Buffer.alloc(n - 4, 3)])
const TETO = 200 * 1024 * 1024

const modo = 'self-host' as 'publico' | 'self-host'

describe('teto de clipes por conta (self-host, sem teto de armazenamento)', () => {
  let s: AppDeTeste
  let token: string | undefined
  let usuario: string
  let vocabRepo: any
  let usoDe: (u: string) => Promise<number>
  let db: any
  let linhas: <T>(r: unknown) => T[]

  const subir = (id: string, n: number) =>
    s.chamar('PUT', `/api/vocab/${id}/audio`, {
      raw: ogg(n),
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        'content-type': 'audio/ogg',
        'x-duracao-ms': '3300',
      },
    })
  const apagar = (id: string) => s.del(`/api/vocab/${id}/audio`, token)

  async function novoCartao(palavra: string): Promise<string> {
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
    const id = lista.find((c) => c.word === palavra)!.id
    usuario ??= linhas<{ user_id: string }>(await db.execute(sql`select user_id from vocab_cards where id = ${id}`))[0]
      .user_id
    return id
  }

  /** Um cartão que já ocupa `bytes` de clipe (sem passar pela rota, que só aceita 512 KB por vez). */
  async function enchimento(palavra: string, bytes: number, reservado = 0) {
    const id = await novoCartao(palavra)
    expect(await vocabRepo.gravarClipe(usuario, id, { chave: `clipe-${id}.ogg`, durMs: 1000, bytes, reservado })).toBe(
      true,
    )
    return id
  }

  beforeAll(async () => {
    process.env.AUDIO_DIR = mkdtempSync(path.join(tmpdir(), 'babel-clipe-teto-'))
    process.env.FREE_STORAGE_MB = '1'
    s = await subirApp({ modo })
    ;({ vocabRepo } = await s.load('../../server/db/repositories/vocab'))
    ;({ db, linhas } = await s.load('../../server/db/db'))
    const quota = await s.load('../../server/lib/storageQuota')
    usoDe = (u) => quota.usoDeArmazenamento(u)
    if (modo === 'publico') {
      const { usersRepo } = await s.load('../../server/db/repositories/users')
      const admin = await s.tokenAdulto('teto-admin', { aal: 'aal2' })
      expect((await s.get('/api/me', admin)).status).toBe(200)
      await usersRepo.setRole('teto-admin', 'admin')
      expect((await s.put('/api/admin/flags/cartao_com_audio', { habilitada: true }, admin)).status).toBe(200)
      token = await s.tokenAdulto('teto-dono')
    } else {
      await db.execute(sql`update flags set habilitada = true where chave = 'cartao_com_audio'`)
    }
  })
  afterAll(async () => {
    delete process.env.AUDIO_DIR
    delete process.env.FREE_STORAGE_MB
    await s.encerrar()
  })

  it('envios simultâneos em cartões diferentes não passam do teto de clipes', async () => {
    await enchimento('quartz', TETO - 5000)
    const a = await novoCartao('anchor')
    const b = await novoCartao('basalt')
    const c = await novoCartao('cobalt')
    const r = await Promise.all([subir(a, 4000), subir(b, 4000), subir(c, 4000)])
    expect(r.filter((x) => x.status === 200)).toHaveLength(1)
    for (const x of r.filter((y) => y.status !== 200)) expect(x.status).toBe(413)
    expect(await vocabRepo.bytesDeClipes(usuario)).toBeLessThanOrEqual(TETO)
    // Libera a conta para os próximos testes (o enchimento não é um clipe real).
    await db.execute(
      sql`update vocab_cards set audio_chave = null, audio_bytes = null, audio_reservado = null where user_id = ${usuario}`,
    )
  })

  it('o tamanho real fica em audio_bytes e o reservado em audio_reservado', async () => {
    const id = await novoCartao('delta')
    const base = await usoDe(usuario)
    expect((await subir(id, 5000)).status).toBe(200)
    const linha = await vocabRepo.clipeDoCartao(usuario, id)
    expect(linha.bytes).toBe(5000)
    // Plano sem teto de armazenamento (self-host) não reserva nada; com teto, reserva o clipe inteiro.
    expect(linha.reservado).toBe(modo === 'publico' ? 5000 : 0)
    expect(await usoDe(usuario)).toBe(base + (modo === 'publico' ? 5000 : 0))
  })

  it('o teto vale também sem teto de armazenamento: clipes gravados pela rota entram na soma', async () => {
    const antes = await vocabRepo.bytesDeClipes(usuario)
    const id = await novoCartao('ember')
    expect((await subir(id, 3000)).status).toBe(200)
    expect(await vocabRepo.bytesDeClipes(usuario)).toBe(antes + 3000)
  })

  it('a devolução da cota usa o valor reservado, não o tamanho real', async () => {
    if (modo !== 'publico') return
    const id = await novoCartao('falcon')
    const base = await usoDe(usuario)
    expect((await subir(id, 5000)).status).toBe(200)
    // O reservado difere do real (conta que mudou de plano): a linha diz 700 e o contador acompanha.
    expect(
      await vocabRepo.gravarClipe(usuario, id, { chave: `clipe-${id}.ogg`, durMs: 3300, bytes: 5000, reservado: 700 }),
    ).toBe(true)
    const quota = await s.load('../../server/lib/storageQuota')
    await quota.ajustarArmazenamento(usuario, 700 - 5000)
    expect(await usoDe(usuario)).toBe(base + 700)
    expect((await apagar(id)).status).toBe(200)
    expect(await usoDe(usuario)).toBe(base)
  })
})
