/**
 * O ÁUDIO DO CARTÃO NA CONTA (openspec `cartao-com-audio-do-trecho` 3.1 e 3.2), modo público, por HTTP:
 *
 * 1. Flag desligada (como nasce): PUT e GET respondem 404 e nada é gravado.
 * 2. Ligada: perfil protegido (menor) recebe 403 ANTES de qualquer reserva de cota ou escrita; outra conta recebe 404 em tudo.
 * 3. O corpo é validado (tipo por magic bytes, duração, tamanho); a cota reserva só o DELTA e DELETE devolve só o reservado.
 * 4. Exclusão em cascata: excluir o cartão, a sessão de origem ou a conta apaga o objeto do armazenamento; a exportação traz o nome.
 */
import { existsSync, mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../caracterizacao/_app'

const ogg = (n: number) => Buffer.concat([Buffer.from('OggS'), Buffer.alloc(n - 4, 3)])
const wav = (n: number) =>
  Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(n - 12, 1)])
const cabecalhos = (t: string, dur = 3300, tipo = 'audio/ogg') => ({
  authorization: `Bearer ${t}`,
  'content-type': tipo,
  'x-duracao-ms': String(dur),
})

describe('áudio do cartão na conta (modo público)', () => {
  let s: AppDeTeste
  let dir: string
  let admin: string
  let usoDe: (u: string) => Promise<number>
  let vocabRepo: any

  const objetos = () => readdirSync(dir).filter((n) => n.startsWith('clipe-'))
  const subir = (token: string, id: string, corpo: Buffer, h: Record<string, string> = cabecalhos(token)) =>
    s.chamar('PUT', `/api/vocab/${id}/audio`, { raw: corpo, headers: h })

  /** Um cartão que passa na régua de qualidade (pista boa: palavra, tradução e frase com a palavra). */
  const dadosDoCartao = (palavra: string, sessionId?: string) => ({
    word: palavra,
    back: `tradução de ${palavra}`,
    sentence: `We saw the ${palavra} from the window yesterday.`,
    srcLang: 'en',
    tgtLang: 'pt',
    sessionId,
  })

  async function novoCartao(token: string, palavra: string, sessionId?: string): Promise<string> {
    const r = await s.post('/api/vocab/bulk-add', { cards: [dadosDoCartao(palavra, sessionId)] }, token)
    expect(r.status).toBe(200)
    const lista = (await (await s.get('/api/vocab', token)).json()) as Array<{ id: string; word: string }>
    return lista.find((c) => c.word === palavra)!.id
  }

  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'babel-clipe-'))
    process.env.AUDIO_DIR = dir
    process.env.FREE_STORAGE_MB = '1'
    s = await subirApp({ modo: 'publico' })
    const { usersRepo } = await s.load('../../server/db/repositories/users')
    ;({ vocabRepo } = await s.load('../../server/db/repositories/vocab'))
    const quota = await s.load('../../server/lib/storageQuota')
    usoDe = (u) => quota.usoDeArmazenamento(u)
    admin = await s.tokenAdulto('clp-admin', { aal: 'aal2' })
    expect((await s.get('/api/me', admin)).status).toBe(200)
    await usersRepo.setRole('clp-admin', 'admin')
  })
  afterAll(async () => {
    delete process.env.AUDIO_DIR
    delete process.env.FREE_STORAGE_MB
    await s.encerrar()
  })

  it('flag desligada: PUT e GET respondem 404 e nada é gravado', async () => {
    const t = await s.tokenAdulto('clp-desligada')
    const id = await novoCartao(t, 'house')
    expect((await subir(t, id, ogg(300))).status).toBe(404)
    expect((await s.get(`/api/vocab/${id}/audio`, t)).status).toBe(404)
    expect(objetos()).toEqual([])
  })

  it('ligada: menor recebe 403 sem reservar cota nem gravar', async () => {
    expect((await s.put('/api/admin/flags/cartao_com_audio', { habilitada: true }, admin)).status).toBe(200)
    const { idadesRepo } = await s.load('../../server/db/repositories/idades')
    await idadesRepo.declarar('clp-menor', '2009-06-01')
    const menor = await s.token('clp-menor')
    const criado = await vocabRepo.bulkAdd('clp-menor', [dadosDoCartao('moon')])
    const id = criado.cards[0].id as string
    const antes = await usoDe('clp-menor')
    const r = await subir(menor, id, ogg(300))
    expect(r.status).toBe(403)
    expect(((await r.json()) as any).code).toBe('perfil_protegido')
    expect((await s.get(`/api/vocab/${id}/audio`, menor)).status).toBe(403)
    expect(await usoDe('clp-menor')).toBe(antes)
    expect(objetos()).toEqual([])
  })

  it('o dono sobe, lê e apaga; outra conta recebe 404 em tudo e não consegue apagar o clipe alheio', async () => {
    const dono = await s.tokenAdulto('clp-dono')
    const outro = await s.tokenAdulto('clp-outro')
    const id = await novoCartao(dono, 'sun')
    const antes = await usoDe('clp-dono')
    const corpo = ogg(400)
    const r = await subir(dono, id, corpo)
    expect(r.status).toBe(200)
    expect(objetos()).toEqual([`clipe-${id}.ogg`])
    expect(await usoDe('clp-dono')).toBe(antes + 400)

    const lido = await s.get(`/api/vocab/${id}/audio`, dono)
    expect(lido.status).toBe(200)
    expect(lido.headers.get('content-type')).toBe('audio/ogg')
    expect(lido.headers.get('cache-control')).toBe('private, no-store')
    expect(lido.headers.get('x-content-type-options')).toBe('nosniff')
    expect(Buffer.from(await lido.arrayBuffer()).equals(corpo)).toBe(true)

    expect((await s.get(`/api/vocab/${id}/audio`, outro)).status).toBe(404)
    expect((await subir(outro, id, ogg(300))).status).toBe(404)
    expect((await s.del(`/api/vocab/${id}/audio`, outro)).status).toBe(404) // não é dela: igual a cartão sem clipe
    expect(objetos()).toEqual([`clipe-${id}.ogg`])
    expect(await usoDe('clp-outro')).toBe(0)

    expect((await s.del(`/api/vocab/${id}/audio`, dono)).status).toBe(200)
    expect(objetos()).toEqual([])
    expect(await usoDe('clp-dono')).toBe(antes)
    expect((await s.get(`/api/vocab/${id}/audio`, dono)).status).toBe(404)
  })

  it('apagar o clipe vale com a flag desligada (a flag só fecha PUT e GET)', async () => {
    const t = await s.tokenAdulto('clp-flag-off')
    const id = await novoCartao(t, 'summit')
    expect((await subir(t, id, ogg(300))).status).toBe(200)
    expect((await s.put('/api/admin/flags/cartao_com_audio', { habilitada: false }, admin)).status).toBe(200)
    try {
      expect((await s.get(`/api/vocab/${id}/audio`, t)).status).toBe(404)
      expect((await s.del(`/api/vocab/${id}/audio`, t)).status).toBe(200)
      expect(objetos().filter((n) => n.includes(id))).toEqual([])
    } finally {
      expect((await s.put('/api/admin/flags/cartao_com_audio', { habilitada: true }, admin)).status).toBe(200)
    }
  })

  it('corpo inválido: tipo, duração e tamanho; trocar o clipe reserva só o delta; trocar de formato apaga o antigo', async () => {
    const t = await s.tokenAdulto('clp-valida')
    const id = await novoCartao(t, 'river')
    const base = await usoDe('clp-valida')
    expect((await subir(t, id, Buffer.from('isto não é áudio, é texto puro'))).status).toBe(400)
    const semDuracao = { authorization: `Bearer ${t}`, 'content-type': 'audio/ogg' }
    expect((await subir(t, id, ogg(300), semDuracao)).status).toBe(400)
    expect((await subir(t, id, ogg(300), cabecalhos(t, 99_000))).status).toBe(400)
    expect((await subir(t, id, ogg(600 * 1024))).status).toBe(413)
    expect(objetos()).toEqual([])
    expect(await usoDe('clp-valida')).toBe(base)

    expect((await subir(t, id, ogg(500))).status).toBe(200)
    expect((await subir(t, id, ogg(300))).status).toBe(200) // menor: devolve a diferença
    expect(await usoDe('clp-valida')).toBe(base + 300)
    expect((await subir(t, id, wav(200), cabecalhos(t, 2000, 'audio/wav'))).status).toBe(200)
    expect(objetos()).toEqual([`clipe-${id}.wav`])
    expect(await usoDe('clp-valida')).toBe(base + 200)
    const r = await s.get(`/api/vocab/${id}/audio`, t)
    expect(r.headers.get('content-type')).toBe('audio/wav')
  })

  it('a cota do plano recusa o clipe que não cabe, com 507, sem gravar nada', async () => {
    const t = await s.tokenAdulto('clp-cheia')
    const id = await novoCartao(t, 'ocean')
    const quota = await s.load('../../server/lib/storageQuota')
    await quota.ajustarArmazenamento('clp-cheia', 1024 * 1024 - 100) // quase no teto de 1 MB do plano
    const r = await subir(t, id, ogg(300))
    expect(r.status).toBe(507)
    expect(objetos().filter((n) => n.includes(id))).toEqual([])
    expect((await vocabRepo.clipeDoCartao('clp-cheia', id)).chave).toBeNull()
  })

  it('excluir o cartão apaga o objeto e devolve a cota; a exportação traz o nome; a sessão de origem leva o clipe junto', async () => {
    const t = await s.tokenAdulto('clp-cascata')
    const sess = await s.post('/api/sessions', { title: 'aula', kind: 'audio' }, t)
    const sessaoId = ((await sess.json()) as any).id as string
    const comSessao = await novoCartao(t, 'mountain', sessaoId)
    const avulso = await novoCartao(t, 'valley')
    const base = await usoDe('clp-cascata')
    expect((await subir(t, comSessao, ogg(300))).status).toBe(200)
    expect((await subir(t, avulso, ogg(200))).status).toBe(200)

    const exp = (await (await s.get('/api/me/exportar', t)).json()) as any
    expect(exp.arquivosDeMidia).toEqual(expect.arrayContaining([`clipe-${comSessao}.ogg`, `clipe-${avulso}.ogg`]))
    const linha = exp.dados.vocabCards.find((c: any) => c.id === avulso)
    expect(linha.audioChave).toBe(`clipe-${avulso}.ogg`)

    // O cartão avulso: DELETE do cartão leva o clipe.
    expect((await s.del(`/api/vocab/${avulso}`, t)).status).toBe(200)
    expect(objetos()).not.toContain(`clipe-${avulso}.ogg`)
    expect(await usoDe('clp-cascata')).toBe(base + 300)

    // A sessão de origem: DELETE da sessão leva o clipe do cartão que nasceu dela.
    expect((await s.del(`/api/sessions/${sessaoId}`, t)).status).toBe(200)
    expect(objetos()).not.toContain(`clipe-${comSessao}.ogg`)
    expect(await usoDe('clp-cascata')).toBe(base)
  })

  it('falha ao gravar o objeto: 500, a cota volta ao que era e nenhum clipe fica apontado', async () => {
    const t = await s.tokenAdulto('clp-falha')
    const id = await novoCartao(t, 'meadow')
    const base = await usoDe('clp-falha')
    const { armazenamentoDeMidia } = await s.load('../../server/routes/sessions')
    const store = armazenamentoDeMidia()
    const original = store.gravar.bind(store)
    store.gravar = async () => {
      throw new Error('disco cheio de mentira')
    }
    try {
      expect((await subir(t, id, ogg(300))).status).toBe(500)
    } finally {
      store.gravar = original
    }
    expect(await usoDe('clp-falha')).toBe(base)
    expect((await vocabRepo.clipeDoCartao('clp-falha', id)).chave).toBeNull()
    expect(objetos().filter((n) => n.includes(id))).toEqual([])
  })

  it('"Apagar todos os áudios" apaga os clipes da conta (só os dela) e devolve a cota', async () => {
    const a = await s.tokenAdulto('clp-todos-a')
    const b = await s.tokenAdulto('clp-todos-b')
    const ca1 = await novoCartao(a, 'lantern')
    const ca2 = await novoCartao(a, 'bridge')
    const cb = await novoCartao(b, 'harbor')
    const base = await usoDe('clp-todos-a')
    expect((await subir(a, ca1, ogg(300))).status).toBe(200)
    expect((await subir(a, ca2, ogg(200))).status).toBe(200)
    expect((await subir(b, cb, ogg(250))).status).toBe(200)
    const r = await s.del('/api/vocab/audio', a)
    expect(r.status).toBe(200)
    expect(((await r.json()) as any).apagados).toBe(2)
    expect(objetos().filter((n) => n.includes(ca1) || n.includes(ca2) || n.includes(cb))).toEqual([`clipe-${cb}.ogg`])
    expect(await usoDe('clp-todos-a')).toBe(base)
    expect((await vocabRepo.clipeDoCartao('clp-todos-a', ca1)).chave).toBeNull()
    expect((await s.get(`/api/vocab/${cb}/audio`, b)).status).toBe(200)
  })

  it('excluir a conta apaga os objetos de clipe do titular e só os dele', async () => {
    const a = await s.tokenAdulto('clp-conta-a')
    const b = await s.tokenAdulto('clp-conta-b')
    const ca = await novoCartao(a, 'stone')
    const cb = await novoCartao(b, 'sandbank')
    expect((await subir(a, ca, ogg(300))).status).toBe(200)
    expect((await subir(b, cb, ogg(300))).status).toBe(200)
    /* No modo público o vínculo de login pode não sair do Supabase de teste (500 com a conta já apagada): o que importa aqui é o objeto. */
    await s.chamar('DELETE', '/api/me', { body: { confirmar: true }, token: a })
    expect(existsSync(path.join(dir, `clipe-${ca}.ogg`))).toBe(false)
    expect(existsSync(path.join(dir, `clipe-${cb}.ogg`))).toBe(true)
  })
})
