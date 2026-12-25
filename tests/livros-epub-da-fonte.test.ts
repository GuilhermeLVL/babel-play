import { describe, expect, it, vi } from 'vitest'

import { arquivoDaPaginaDeDownload, epubParaBaixar } from '../src/core/livros/epubDaFonte'
import { epubDaFonte } from '../src/lib/livros/epubDaFonte'

describe('Baixar EPUB do catálogo: só Standard Ebooks (CC0), link direto à fonte', () => {
  const epub = 'https://standardebooks.org/ebooks/a/b/downloads/a_b.epub'
  it('Standard Ebooks ganha o link da própria fonte', () => {
    expect(epubParaBaixar({ fonte: 'standard-ebooks', formatos: { epub } })).toBe(`${epub}?source=download`)
  })
  it('Gutenberg, Wikisource e Internet Archive NÃO ganham', () => {
    for (const fonte of ['gutenberg-curado', 'wikisource', 'internet-archive-aberto']) {
      expect(epubParaBaixar({ fonte, formatos: { epub } })).toBeNull()
    }
  })
  it('host que não é da Standard Ebooks, http ou sem EPUB: nada', () => {
    expect(epubParaBaixar({ fonte: 'standard-ebooks', formatos: { epub: 'https://evil.exemplo/a.epub' } })).toBeNull()
    expect(
      epubParaBaixar({ fonte: 'standard-ebooks', formatos: { epub: 'http://standardebooks.org/a.epub' } }),
    ).toBeNull()
    expect(epubParaBaixar({ fonte: 'standard-ebooks', formatos: {} })).toBeNull()
  })
})

describe('A página "seu download começou" da Standard Ebooks não vira livro', () => {
  const pedido = 'https://standardebooks.org/ebooks/a/b/downloads/a_b.epub?source=download'
  const pagina = (url: string) =>
    `<!doctype html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=${url}"></head>`
  const arquivo = '/ebooks/a/b/downloads/a_b.epub?download-token=1.abc'
  const EPUB = new Blob([new Uint8Array([0x50, 0x4b, 3, 4, 9])])

  it('acha o arquivo na própria página, e só nela mesma', () => {
    expect(arquivoDaPaginaDeDownload(pagina(arquivo), pedido)).toBe(`https://standardebooks.org${arquivo}`)
    expect(arquivoDaPaginaDeDownload(pagina('https://evil.exemplo/a_b.epub?x=1'), pedido)).toBeNull()
    expect(arquivoDaPaginaDeDownload(pagina('//evil.exemplo/a_b.epub?x=1'), pedido)).toBeNull()
    expect(arquivoDaPaginaDeDownload(pagina('/ebooks/outro.epub?x=1'), pedido)).toBeNull()
    expect(arquivoDaPaginaDeDownload(pagina(arquivo), 'https://evil.exemplo/a_b.epub')).toBeNull()
    expect(arquivoDaPaginaDeDownload('<h1>Oi</h1>', pedido)).toBeNull()
  })
  it('segue a página uma vez e devolve o EPUB', async () => {
    const pedir = vi.fn(async (u: string) => (u === pedido ? new Blob([pagina(arquivo)]) : EPUB))
    expect(await epubDaFonte(pedido, pedir)).toBe(EPUB)
    expect(pedir).toHaveBeenCalledTimes(2)
  })
  it('EPUB direto: um pedido só; página sem saída (ou em círculo): nada', async () => {
    const direto = vi.fn(async () => EPUB)
    expect(await epubDaFonte(pedido, direto)).toBe(EPUB)
    expect(direto).toHaveBeenCalledTimes(1)
    expect(await epubDaFonte(pedido, async () => new Blob(['<h1>Manutenção</h1>']))).toBeNull()
    const circulo = vi.fn(async () => new Blob([pagina(arquivo)]))
    expect(await epubDaFonte(pedido, circulo)).toBeNull()
    expect(circulo).toHaveBeenCalledTimes(2)
  })
})
