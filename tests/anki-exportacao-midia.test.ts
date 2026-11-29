/**
 * A MÍDIA LOCAL NO `.apkg` (openspec `cartao-com-captura-de-tela` 4.1 e `cartao-com-audio-do-trecho` 4.1):
 * a cena e o clipe só viajam se a pessoa marcou "Levar as imagens" / "Levar o áudio" (padrão: desmarcados).
 * O arquivo é relido pelo MESMO leitor do navegador (`tests/harness/lerApkgNode.ts`).
 */
import 'fake-indexeddb/auto'

import { unzipSync } from 'fflate'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { montarApkg } from '../src/lib/anki/montarApkg'
import { armazemDeAudioDoCartao } from '../src/lib/cartoes/audioDoCartao/armazem'
import { armazemDeCenas, guardarCenaDoCartao } from '../src/lib/cartoes/cenaDoCartao'
import { anexarMidiaLocal } from '../src/lib/cartoes/midiaParaExportar'
import { definirEstadoDasFlags } from '../src/lib/flagsCache'
import { abrirSqlite, lerApkg } from './harness/lerApkgNode'

const protegido = vi.hoisted(() => ({ valor: false }))
vi.mock('../src/lib/protecaoDoMenor', () => ({ perfilProtegido: () => protegido.valor }))

const imagem = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' })
const clipe = new Blob([new Uint8Array([9, 8, 7])], { type: 'audio/ogg' })

const carta = (id: string, frente: string) => ({ id, frente, verso: `${frente}!`, exemplo: `Frase de ${frente}` })

beforeEach(async () => {
  protegido.valor = false
  definirEstadoDasFlags({ cartao_com_cena: { ligada: true }, cartao_com_audio: { ligada: true } } as never)
  await armazemDeCenas().apagarTudo()
  await armazemDeAudioDoCartao().apagarTudo()
  await guardarCenaDoCartao('c1', imagem)
  await armazemDeAudioDoCartao().gravar('c1', { audio: clipe, durMs: 2000 })
})

describe('montarApkg com mídia', () => {
  it('leva <img> e [sound:] no campo Frase e os arquivos no zip, citados no mapa media', async () => {
    const bytes = await montarApkg(
      [
        {
          frente: 'casa',
          verso: 'house',
          exemplo: 'A casa <é> boa',
          imagem: { bytes: new Uint8Array([1, 2, 3, 4]), extensao: 'webp' },
          clipe: { bytes: new Uint8Array([9, 8, 7]), extensao: 'ogg' },
        },
        { frente: 'sol', verso: 'sun' },
      ],
      'x',
      abrirSqlite,
    )
    const zip = unzipSync(bytes)
    const mapa = JSON.parse(new TextDecoder().decode(zip.media)) as Record<string, string>
    expect(Object.values(mapa).sort()).toEqual(['frasy-cena-0.webp', 'frasy-clipe-0.ogg'])
    for (const [n, nome] of Object.entries(mapa)) expect(zip[n].length).toBe(nome.endsWith('webp') ? 4 : 3)

    const lido = await lerApkg(bytes)
    const casa = lido.notas.find((n) => n.frente === 'casa')!
    expect(casa.midia?.imagens).toContain('frasy-cena-0.webp')
    expect(casa.midia?.sons).toContain('frasy-clipe-0.ogg')
    expect(lido.notas.find((n) => n.frente === 'sol')!.midia).toBeUndefined()
  })

  it('sem mídia nos cartões o mapa media continua vazio', async () => {
    const zip = unzipSync(await montarApkg([{ frente: 'a', verso: 'b' }], 'x', abrirSqlite))
    expect(new TextDecoder().decode(zip.media)).toBe('{}')
    expect(Object.keys(zip).sort()).toEqual(['collection.anki2', 'media'])
  })

  it('recusa extensão fora da lista e arquivo grande demais', async () => {
    const mal = (extensao: string, n = 3) => ({
      frente: 'a',
      verso: 'b',
      imagem: { bytes: new Uint8Array(n), extensao },
    })
    await expect(montarApkg([mal('svg')], 'x', abrirSqlite)).rejects.toThrow(/imagem/)
    await expect(montarApkg([mal('webp', 600 * 1024)], 'x', abrirSqlite)).rejects.toThrow(/tamanho/)
  })
})

describe('anexarMidiaLocal (a caixa "Levar...")', () => {
  it('padrão desmarcado: nada de mídia, mesmo com cena e clipe guardados', async () => {
    const [c] = await anexarMidiaLocal([carta('c1', 'casa')], { imagens: false, audios: false })
    expect(c.imagem).toBeUndefined()
    expect(c.clipe).toBeUndefined()
    const zip = unzipSync(await montarApkg([c], 'x', abrirSqlite))
    expect(Object.keys(zip).sort()).toEqual(['collection.anki2', 'media'])
  })

  it('marcado: relê dois arquivos (com e sem mídia) pelo leitor', async () => {
    const [c1, c2] = await anexarMidiaLocal([carta('c1', 'casa'), carta('c2', 'sol')], { imagens: true, audios: true })
    expect(c1.imagem?.extensao).toBe('webp')
    expect(c1.clipe?.extensao).toBe('ogg')
    expect(c2.imagem).toBeUndefined()
    const lido = await lerApkg(await montarApkg([c1, c2], 'x', abrirSqlite))
    expect(lido.notas[0].midia?.imagens).toHaveLength(1)
    expect(lido.notas[0].midia?.sons).toHaveLength(1)
    expect(lido.notas[1].midia).toBeUndefined()
  })

  it('marcar só as imagens não leva o áudio, e vice-versa', async () => {
    const [so] = await anexarMidiaLocal([carta('c1', 'casa')], { imagens: true, audios: false })
    expect(so.imagem).toBeDefined()
    expect(so.clipe).toBeUndefined()
    const [audio] = await anexarMidiaLocal([carta('c1', 'casa')], { imagens: false, audios: true })
    expect(audio.imagem).toBeUndefined()
    expect(audio.clipe).toBeDefined()
  })

  it('perfil protegido ou flag desligada: a imagem não sai nem marcada', async () => {
    protegido.valor = true
    const [a] = await anexarMidiaLocal([carta('c1', 'casa')], { imagens: true, audios: false })
    expect(a.imagem).toBeUndefined()
    protegido.valor = false
    definirEstadoDasFlags({ cartao_com_cena: { ligada: false }, cartao_com_audio: { ligada: false } } as never)
    const [b] = await anexarMidiaLocal([carta('c1', 'casa')], { imagens: true, audios: true })
    expect(b.imagem).toBeUndefined()
    expect(b.clipe).toBeUndefined()
  })

  it('tipo de arquivo desconhecido no armazém fica de fora em vez de quebrar a exportação', async () => {
    await armazemDeCenas().gravar('c3', { audio: new Blob([new Uint8Array(4)], { type: 'image/svg+xml' }), durMs: 0 })
    const [c] = await anexarMidiaLocal([carta('c3', 'lua')], { imagens: true, audios: false })
    expect(c.imagem).toBeUndefined()
  })
})
