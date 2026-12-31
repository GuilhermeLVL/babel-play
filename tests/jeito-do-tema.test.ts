// @vitest-environment jsdom
/**
 * O JEITO DE CADA TEMA SE MEXER (openspec `movimento-por-tema`): todo tema do catálogo tem o jeito completo, só com opções que
 * existem; o que a pessoa troca vale por cima e volta com um toque; e nada passa do tempo de uma interação.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CORES_DOS_TEMAS } from '../src/core/leitura/perfilDeLeitura'
import { CATALOGO_DA_LOJA } from '../src/core/loja'
import {
  JEITO_DA_CASA,
  JEITO_DOS_TEMAS,
  jeitoDe,
  lerPecas,
  OPCOES_DO_JEITO,
  PASSOS,
  PECAS_DO_JEITO,
} from '../src/core/sinal/jeitoDoTema'
import { contarPalavras, desenharVoz, duracaoDaFala, VEU_DO_FOCO } from '../src/lib/leitor/destaqueDaVoz'
import { quadrosDaVirada } from '../src/lib/leitor/viradaDaPagina'
import { duracaoDaTela, quadrosDaTela } from '../src/lib/movimento/entradaDaTela'
import { quadrosDaMarca } from '../src/lib/movimento/viagemDaMarca'

const temas = CATALOGO_DA_LOJA.filter((i) => i.tipo === 'tema').map((i) => i.alvo)

describe('a tabela', () => {
  it('todo tema do catálogo tem um jeito, e não sobra jeito sem tema', () => {
    expect(Object.keys(JEITO_DOS_TEMAS).sort()).toEqual([...temas].sort())
  })
  it.each(temas)('%s: as oito peças, só com opções que existem', (tema) => {
    const j = JEITO_DOS_TEMAS[tema]
    for (const p of PECAS_DO_JEITO) expect(OPCOES_DO_JEITO[p], `${tema}.${p}`).toContain(j[p])
    expect(PASSOS).toHaveProperty(j.passo)
    expect(Object.values(j.fisica).every(Number.isFinite)).toBe(true)
  })
  it('dois temas não se mexem do mesmo jeito, e os principais diferem em pelo menos quatro peças', () => {
    const lista = temas.map((t) => PECAS_DO_JEITO.map((p) => JEITO_DOS_TEMAS[t][p]))
    expect(new Set(lista.map(String)).size).toBe(temas.length)
    const principais = ['sinal', 'fliperama', 'agua', 'jardim', 'observatorio', 'neon', 'papel', 'radio']
    for (const a of principais)
      for (const b of principais) {
        if (a >= b) continue
        const difere = PECAS_DO_JEITO.filter((p) => JEITO_DOS_TEMAS[a][p] !== JEITO_DOS_TEMAS[b][p])
        expect(difere.length, `${a} × ${b}`).toBeGreaterThanOrEqual(4)
      }
  })
  it('toda opção é de algum tema, ou só se chega nela montando', () => {
    const sobram = PECAS_DO_JEITO.flatMap((p) =>
      OPCOES_DO_JEITO[p].filter((o) => !temas.some((t) => JEITO_DOS_TEMAS[t][p] === o)).map((o) => `${p}.${o}`),
    )
    expect(sobram).toEqual(['grao.letra'])
  })
  it('tema desconhecido se mexe como a casa', () => expect(jeitoDe('nao-existe')).toEqual(JEITO_DA_CASA))
})

describe('o que a pessoa monta', () => {
  let guardado: Record<string, string>
  beforeEach(() => {
    guardado = {}
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => guardado[k] ?? null,
      setItem: (k: string, v: string) => void (guardado[k] = v),
    })
    vi.resetModules()
    document.documentElement.dataset.visual = 'sinal'
    document.documentElement.dataset.theme = 'jardim'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    delete document.documentElement.dataset.visual
    delete document.documentElement.dataset.theme
  })
  const abrir = () => import('../src/lib/sinal/gosto')

  it('a peça trocada vale por cima do tema, fica guardada e segue a pessoa para outro tema', async () => {
    let g = await abrir()
    g.escolherPeca('jardim', 'tela', 'faixa')
    expect(g.jeitoAgora()).toMatchObject({ tela: 'faixa', grao: 'folha' })
    vi.resetModules()
    g = await abrir()
    expect(g.gosto().pecas).toEqual({ tela: 'faixa' })
    document.documentElement.dataset.theme = 'fliperama'
    expect(g.jeitoAgora()).toMatchObject({ tela: 'faixa', grao: 'pixel', passo: 'saltos' })
  })
  it('escolher o que o tema já usa é voltar a seguir o tema', async () => {
    const g = await abrir()
    g.escolherPeca('jardim', 'grao', 'estrela')
    g.escolherPeca('jardim', 'grao', 'folha')
    expect(g.gosto().pecas).toEqual({})
  })
  it('um botão devolve tudo ao tema', async () => {
    const g = await abrir()
    g.escolherPeca('jardim', 'grao', 'estrela')
    g.mudarGosto({ fluidez: 2 })
    g.voltarAoJeitoDoTema()
    expect(g.gosto()).toEqual({ pecas: {}, fluidez: 1, tamanho: 1 })
    expect(g.jeitoAgora()).toEqual(JEITO_DOS_TEMAS.jardim)
    expect(JSON.parse(guardado['frasy.particulas'])).toEqual({ pecas: {}, fluidez: 1, tamanho: 1 })
  })
  it('fora do desenho do Sinal, o jeito é o de sempre', async () => {
    const g = await abrir()
    delete document.documentElement.dataset.visual
    expect(g.jeitoAgora()).toEqual(JEITO_DA_CASA)
  })
  it('lixo guardado não vira opção', () => {
    expect(lerPecas({ tela: 'teletransporte', grao: 'folha', outra: 1, marca: 3 })).toEqual({ grao: 'folha' })
    expect(lerPecas(null)).toEqual({})
    expect(lerPecas('grao')).toEqual({})
  })
})

describe('a troca de tela', () => {
  const caixa = { left: 0, top: 70, width: 1280, height: 730 }
  const toque = { x: 200, y: 300, caixa: { left: 150, top: 250, right: 260, bottom: 350 } as DOMRect }
  it('nunca passa de meio segundo, em passo nenhum', () => {
    for (const j of OPCOES_DO_JEITO.tela)
      for (const p of Object.keys(PASSOS) as (keyof typeof PASSOS)[]) expect(duracaoDaTela(j, p)).toBeLessThan(500)
  })
  it('só mexe em transform, opacity e recorte, e acaba com a tela inteira à vista', () => {
    for (const j of OPCOES_DO_JEITO.tela) {
      const q = quadrosDaTela(j, { passo: 'translateX(10px)', lado: 1, toque }, caixa)
      for (const k of q)
        for (const nome of Object.keys(k)) expect(['transform', 'opacity', 'clipPath', 'offset']).toContain(nome)
      const fim = q.at(-1)!
      if (fim.transform) expect(fim.transform).toBe('none')
      if (fim.clipPath) expect(String(fim.clipPath)).toMatch(/^(circle\(11\d\dpx|inset\(0(px)? 0)/)
    }
  })
  it('sem toque (teclado, link direto) quem nasce do toque vira o passo curto', () => {
    for (const j of ['circulo', 'abre'] as const)
      expect(quadrosDaTela(j, { passo: 'translateY(8px)', lado: 0 }, caixa)[0]).toEqual({
        opacity: 0,
        transform: 'translateY(8px)',
      })
  })
})

describe('a marca do menu', () => {
  it('todo jeito parte de onde ela estava e para no lugar', () => {
    for (const j of ['desliza', 'elastica', 'salta'] as const) {
      const q = quadrosDaMarca(j, -120, 1.5, 40)
      expect(String(q[0].translate)).toContain('-120')
      expect(q.at(-1)).toEqual({ translate: '0px', scale: '1 1' })
    }
  })
  it('esticada, cobre do nome de antes ao novo', () => {
    /* de -150..-90 a -20..20: 170 px, com o meio em -65 */
    expect(quadrosDaMarca('elastica', -120, 1.5, 40)[1]).toMatchObject({ translate: '-65.0px', scale: '4.250 1' })
  })
})

describe('a narração', () => {
  it('reparte a frase pelo tamanho das palavras, e o aviso da voz manda mais que o relógio', () => {
    vi.useFakeTimers()
    const vistas: number[] = []
    const c = contarPalavras([{ letra: 0, tamanho: 3 }, { letra: 4, tamanho: 7 }, { letra: 12, tamanho: 3 }], (i) => vistas.push(i)) // prettier-ignore
    c.comecou(1600)
    expect(vistas).toEqual([0])
    vi.advanceTimersByTime(410)
    expect(vistas).toEqual([0, 1])
    c.naLetra(12)
    vi.advanceTimersByTime(5000)
    expect(vistas).toEqual([0, 1, 2])
    vi.useRealTimers()
  })
  it('a frase inteira está marcada em todo jeito, mesmo antes de a voz começar', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as never
    for (const jeito of ['palavra', 'bolinha', 'foco', 'risco'] as const) {
      const linhas = [{ x: 10, y: 20, w: 100, h: 18 }, { x: 0, y: 46, w: 60, h: 18 }] // prettier-ignore
      const { g } = desenharVoz(linhas, { jeito, cor: 'red', fundo: 'white', palavras: [] })
      expect(g.querySelectorAll('g > rect')).toHaveLength(2)
      expect(g.hasAttribute('data-narracao')).toBe(true)
    }
  })
  it('no jeito foco, o texto que recua ainda se lê (4,5:1) em toda cor de página', () => {
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
    const lum = (c: number[]) => {
      const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    for (const [nome, c] of Object.entries(CORES_DOS_TEMAS)) {
      const [texto, fundo] = [rgb(c.texto), rgb(c.fundo)]
      const visto = lum(texto.map((v, i) => v * (1 - VEU_DO_FOCO) + fundo[i] * VEU_DO_FOCO))
      const f = lum(fundo)
      expect((Math.max(visto, f) + 0.05) / (Math.min(visto, f) + 0.05), nome).toBeGreaterThan(4.5)
    }
  })
  it('a fala mais rápida dura menos, e nunca um piscar', () => {
    expect(duracaoDaFala(145, 1)).toBe(10_000)
    expect(duracaoDaFala(145, 2)).toBe(5000)
    expect(duracaoDaFala(2, 1)).toBe(400)
  })
})

describe('a página que vira', () => {
  it('avançar leva a velha por cima; voltar traz a nova por cima, pelo mesmo caminho', () => {
    for (const j of ['folha', 'pilha'] as const) {
      const vai = quadrosDaVirada(j, 1, 1)
      const volta = quadrosDaVirada(j, -1, 1)
      expect([vai.porCima, volta.porCima]).toEqual(['velha', 'nova'])
      expect(volta.nova.quadros[0]).toEqual(vai.velha.quadros[1])
      expect(vai.velha.ms).toBeLessThan(500)
    }
  })
  it('num livro da direita para a esquerda, a folha sai para o outro lado', () => {
    expect(quadrosDaVirada('folha', 1, -1).velha.quadros[1].transform).toContain('rotateY(96deg)')
  })
})
