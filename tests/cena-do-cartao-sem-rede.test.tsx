// @vitest-environment jsdom
/**
 * A CENA NUNCA SAI DO APARELHO (openspec `cartao-com-captura-de-tela` 4.2).
 *
 * O Playwright não faz compartilhamento de tela real, então o fluxo completo (quadro -> folha -> cobrir -> Guardar -> abrir
 * no verso -> exportar com a caixa desmarcada) roda aqui com a folha e o armazém REAIS (só o canvas é falso, o jsdom não
 * tem) e com TODOS os canais de rede do navegador vigiados: `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket` e
 * `EventSource`. A asserção é a da spec: nenhuma requisição leva imagem, e nesta tela nenhuma requisição leva nada.
 */
import 'fake-indexeddb/auto'

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { unzipSync } from 'fflate'
import React from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import FolhaDaCena from '../src/components/views/captura/FolhaDaCena'
import { montarApkg } from '../src/lib/anki/montarApkg'
import { abrirCenaDoCartao, armazemDeCenas, guardarCenaDoCartao } from '../src/lib/cartoes/cenaDoCartao'
import { anexarMidiaLocal } from '../src/lib/cartoes/midiaParaExportar'
import { definirEstadoDasFlags } from '../src/lib/flagsCache'
import { abrirSqlite } from './harness/lerApkgNode'

vi.mock('../src/lib/protecaoDoMenor', () => ({ perfilProtegido: () => false }))

const rede = { chamadas: [] as string[] }

beforeAll(() => {
  const proto = HTMLDialogElement.prototype as unknown as Record<string, unknown>
  proto.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  proto.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
})

beforeEach(async () => {
  rede.chamadas = []
  const registra = (canal: string) => () => {
    rede.chamadas.push(canal)
    throw new Error(`rede proibida: ${canal}`)
  }
  vi.stubGlobal('fetch', registra('fetch'))
  vi.stubGlobal('WebSocket', registra('WebSocket'))
  vi.stubGlobal('EventSource', registra('EventSource'))
  vi.spyOn(XMLHttpRequest.prototype, 'send').mockImplementation(registra('XMLHttpRequest'))
  Object.defineProperty(navigator, 'sendBeacon', { value: registra('sendBeacon'), configurable: true })
  /* O jsdom não tem canvas: o contexto é um vazio e `toBlob` entrega um WebP de mentira. */
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    save() {},
    restore() {},
    fillRect() {},
    drawImage() {},
  } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb, tipo) =>
    cb(new Blob([new Uint8Array(32).fill(5)], { type: tipo ?? 'image/webp' })),
  )
  definirEstadoDasFlags({ cartao_com_cena: { ligada: true } } as never)
  await armazemDeCenas().apagarTudo()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const quadro = () => Object.assign(document.createElement('canvas'), { width: 480, height: 270 })

describe('a cena não sai do aparelho', () => {
  it('quadro, cobertura, Guardar, abrir e exportar sem a caixa: zero requisições, imagem só no IndexedDB', async () => {
    render(
      <FolhaDaCena
        quadro={quadro()}
        telaInteira={false}
        aoGuardar={(imagem) => guardarCenaDoCartao('c1', imagem)}
        aoFechar={() => {}}
      />,
    )
    fireEvent.click(screen.getByTestId('guardar-cena'))
    await waitFor(async () => expect(await abrirCenaDoCartao('c1')).not.toBeNull())
    expect((await abrirCenaDoCartao('c1'))?.type).toBe('image/webp')

    /* Exportar com "Levar as imagens" DESMARCADA (o padrão): o .apkg nasce sem mídia e sem rede. */
    const [semImagem] = await anexarMidiaLocal([{ id: 'c1', frente: 'casa', verso: 'house' }], {
      imagens: false,
      audios: false,
    })
    const zip = unzipSync(await montarApkg([semImagem], 'x', abrirSqlite))
    expect(new TextDecoder().decode(zip.media)).toBe('{}')

    /* E MARCADA: a imagem vai no arquivo local, ainda sem nenhuma requisição. */
    const [comImagem] = await anexarMidiaLocal([{ id: 'c1', frente: 'casa', verso: 'house' }], {
      imagens: true,
      audios: false,
    })
    const zipComImagem = unzipSync(await montarApkg([comImagem], 'x', abrirSqlite))
    expect(Object.values(JSON.parse(new TextDecoder().decode(zipComImagem.media)))).toEqual(['frasy-cena-0.webp'])

    expect(rede.chamadas).toEqual([])
  })
})
