import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { gerarLivro } from '../scripts/audiolivros/gerar-livro.mjs'
import { criarSintetizadorFalso } from '../scripts/audiolivros/sintetizador.mjs'
import {
  avaliarOuro,
  criarFila,
  gerarElencoDoCapitulo,
  perguntarPorCli,
  promptDoElenco,
} from '../scripts/livros/gerar-elenco.mjs'
import { type ManifestoDeAudio, validarManifesto } from '../src/core/leitura/audiolivro'
import {
  avaliarElencoContraOuro,
  elencoComoPrevias,
  faixasDeTimbre,
  livroFicaComElenco,
  montarElencoDoCapitulo,
  vozesPorFrase,
} from '../src/core/leitura/elencoDoLivro'

const TEXTOS = ['A porta abriu.', '— Entre, disse Ana.', '— Obrigado, respondeu Bruno.', 'Ninguém mais falou.']
const FICHA = ['Ana', 'Bruno']

const resposta = (frases: object[]) => JSON.stringify({ frases })

describe('montarElencoDoCapitulo', () => {
  it('aceita a marcação válida do modelo e guarda o hash das frases', async () => {
    const { elenco, relatorio } = await montarElencoDoCapitulo({
      livroId: 'pg-1',
      nn: 1,
      idioma: 'pt',
      textos: TEXTOS,
      personagens: FICHA,
      bruto: {
        frases: [
          { indice: 0, falante: 'narrador', emocao: 'neutro', confianca: 0.9 },
          { indice: 1, falante: 'personagem', nome: 'Ana', emocao: 'feliz', confianca: 0.9 },
          { indice: 2, falante: 'personagem', nome: 'Bruno', emocao: 'neutro', confianca: 0.8 },
          { indice: 3, falante: 'narrador', emocao: 'neutro', confianca: 0.9 },
        ],
      },
    })
    expect(elenco.frases.map((f) => f.falante)).toEqual([null, 'Ana', 'Bruno', null])
    expect(elenco.frases[1].emocao).toBe('feliz')
    expect(elenco.hashDasFrases).toMatch(/^[0-9a-f]{16}$/)
    expect(relatorio).toMatchObject({ doModelo: 4, daHeuristica: 0, inventadas: 0 })
  })

  it('nome fora da ficha vira narrador (nunca inventa personagem) e a heurística cobre o que o modelo não marcou', async () => {
    const { elenco, relatorio } = await montarElencoDoCapitulo({
      livroId: 'pg-1',
      nn: 1,
      idioma: 'pt',
      textos: TEXTOS,
      personagens: FICHA,
      bruto: { frases: [{ indice: 1, falante: 'personagem', nome: 'Zeca', emocao: 'bravo', confianca: 0.95 }] },
    })
    expect(relatorio.inventadas).toBe(1)
    expect(elenco.frases[1].falante).toBeNull()
    expect(elenco.frases).toHaveLength(TEXTOS.length)
    expect(elenco.frases.every((f) => f.falante === null || FICHA.includes(f.falante))).toBe(true)
  })

  it('sem resposta do modelo (null), só a heurística: nunca lança', async () => {
    const { elenco, relatorio } = await montarElencoDoCapitulo({
      livroId: 'pg-1',
      nn: 2,
      idioma: 'pt',
      textos: TEXTOS,
      personagens: FICHA,
      bruto: null,
    })
    expect(relatorio.doModelo).toBe(0)
    expect(elenco.frases).toHaveLength(TEXTOS.length)
  })
})

describe('elencoComoPrevias', () => {
  it('devolve as marcações quando o hash do texto bate', async () => {
    const { elenco } = await montarElencoDoCapitulo({
      livroId: 'x',
      nn: 1,
      idioma: 'pt',
      textos: TEXTOS,
      personagens: FICHA,
      bruto: { frases: [{ indice: 1, falante: 'personagem', nome: 'Ana', emocao: 'neutro', confianca: 0.9 }] },
    })
    const previas = await elencoComoPrevias(elenco, TEXTOS)
    expect(previas?.[1]?.falante).toEqual({ tipo: 'personagem', nome: 'Ana' })
  })

  it('texto que mudou, versão errada ou lixo: null (a heurística cobre)', async () => {
    const { elenco } = await montarElencoDoCapitulo({
      livroId: 'x',
      nn: 1,
      idioma: 'pt',
      textos: TEXTOS,
      personagens: FICHA,
      bruto: null,
    })
    expect(await elencoComoPrevias(elenco, [...TEXTOS.slice(0, 3), 'Outro texto.'])).toBeNull()
    expect(await elencoComoPrevias({ ...elenco, versao: 9 }, TEXTOS)).toBeNull()
    expect(await elencoComoPrevias('lixo', TEXTOS)).toBeNull()
    expect(await elencoComoPrevias(null, TEXTOS)).toBeNull()
  })
})

describe('faixasDeTimbre', () => {
  const VOZES = ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5']

  it('o narrador mantém a voz do livro e as personagens ganham timbres distintos dele (determinístico)', () => {
    const a = faixasDeTimbre(['Ana', 'Bruno', 'Carla'], VOZES, 'F1')
    const b = faixasDeTimbre(['Carla', 'Bruno', 'Ana'], VOZES, 'F1')
    expect(a.elenco).toBe(true)
    expect(a.narrador).toBe('F1')
    expect(Object.values(a.personagens)).not.toContain('F1')
    expect(new Set(Object.values(a.personagens)).size).toBe(3)
    expect(a.personagens).toEqual(b.personagens)
    expect(a.timbres).toBe(4)
  })

  it('sem timbres suficientes (uma voz só) ou sem personagens: só narrador, sem inventar faixa', () => {
    expect(faixasDeTimbre(['Ana'], ['F1'], 'F1')).toMatchObject({ elenco: false, personagens: {}, timbres: 1 })
    expect(faixasDeTimbre([], VOZES, 'F1').elenco).toBe(false)
  })

  it('voz do narrador fora da lista fechada do motor: sem elenco', () => {
    expect(faixasDeTimbre(['Ana'], VOZES, 'clonada').elenco).toBe(false)
  })

  it('vozesPorFrase: a de cada personagem onde ela fala, a do narrador no resto', async () => {
    const { elenco } = await montarElencoDoCapitulo({
      livroId: 'x',
      nn: 1,
      idioma: 'pt',
      textos: TEXTOS,
      personagens: FICHA,
      bruto: {
        frases: [
          { indice: 1, falante: 'personagem', nome: 'Ana', emocao: 'neutro', confianca: 0.9 },
          { indice: 2, falante: 'personagem', nome: 'Bruno', emocao: 'neutro', confianca: 0.9 },
        ],
      },
    })
    const faixas = faixasDeTimbre(FICHA, VOZES, 'F1')
    const v = vozesPorFrase(elenco, faixas)
    expect(v[0]).toBe('F1')
    expect(v[1]).toBe(faixas.personagens.Ana)
    expect(v[2]).toBe(faixas.personagens.Bruno)
    expect(v[1]).not.toBe(v[2])
  })
})

describe('avaliarElencoContraOuro (o portão do gold set)', () => {
  const ouro = (n: number, pista: 'explicita' | 'implicita') =>
    Array.from({ length: n }, () => ({ falante: 'Ana', pista }))
  const dado = (acertos: number, n: number, confianca = 0.9) =>
    Array.from({ length: n }, (_, i) => ({ falante: i < acertos ? 'Ana' : 'Bruno', confianca }))

  it('aprova com 90% nas explícitas, 75% nas implícitas e a amostra mínima do idioma', () => {
    const o = [...ouro(150, 'explicita'), ...ouro(50, 'implicita')]
    const d = [...dado(135, 150), ...dado(38, 50)]
    const a = avaliarElencoContraOuro('pt', o, d)
    expect(a).toMatchObject({ aprovado: true, amostraSuficiente: true, motivos: [] })
    expect(livroFicaComElenco(a)).toBe(true)
  })

  it('reprova abaixo do limiar: o livro fica só com o narrador', () => {
    const o = [...ouro(150, 'explicita'), ...ouro(50, 'implicita')]
    const a = avaliarElencoContraOuro('pt', o, [...dado(120, 150), ...dado(20, 50)])
    expect(a.aprovado).toBe(false)
    expect(a.motivos).toHaveLength(2)
    expect(livroFicaComElenco(a)).toBe(false)
  })

  it('amostra curta não aprova, nem com 100%; idioma sem meta também não', () => {
    expect(avaliarElencoContraOuro('pt', ouro(30, 'explicita'), dado(30, 30)).amostraSuficiente).toBe(false)
    expect(avaliarElencoContraOuro('pt', ouro(30, 'explicita'), dado(30, 30)).aprovado).toBe(false)
    expect(avaliarElencoContraOuro('en', ouro(100, 'explicita'), dado(100, 100)).aprovado).toBe(true)
    expect(avaliarElencoContraOuro('ja', ouro(500, 'explicita'), dado(500, 500)).aprovado).toBe(false)
  })

  it('confiança abaixo do mínimo cai no narrador e conta como erro; narração do ouro não entra', () => {
    const o = [{ falante: 'narrador', pista: 'explicita' as const }, ...ouro(10, 'explicita')]
    const d = [{ falante: 'Ana', confianca: 0.9 }, ...dado(10, 10, 0.3)]
    const a = avaliarElencoContraOuro('en', o, d)
    expect(a.explicitas).toMatchObject({ acertos: 0, total: 10 })
  })

  it('livroFicaComElenco: idioma sem avaliação não ganha elenco', () => {
    expect(livroFicaComElenco(undefined)).toBe(false)
  })
})

describe('gerar-elenco (script offline)', () => {
  it('o pedido leva o texto numerado e a ficha, nada além', () => {
    const p = promptDoElenco({ idioma: 'pt', personagens: FICHA, textos: TEXTOS })
    expect(p).toContain('1: — Entre, disse Ana.')
    expect(p).toContain('["Ana","Bruno"]')
    expect(p).toContain('português')
  })

  it('capítulo longo vai em blocos e o índice local volta ao do capítulo', async () => {
    const pedidos: string[] = []
    const perguntar = vi.fn(async (prompt: string) => {
      pedidos.push(prompt)
      const ult = Number(/(\d+): [^\n]*$/.exec(prompt)?.[1])
      return `Claro:\n${resposta(
        Array.from({ length: ult + 1 }, (_, i) => ({
          indice: i,
          falante: 'narrador',
          emocao: 'neutro',
          confianca: 0.9,
        })),
      )}`
    })
    const textos = Array.from({ length: 5 }, (_, i) => `Frase ${i}.`)
    const r = await gerarElencoDoCapitulo({
      livroId: 'pg-1',
      nn: 1,
      idioma: 'pt',
      textos,
      personagens: FICHA,
      perguntar,
      frasesPorPedido: 2,
    })
    expect(pedidos).toHaveLength(3)
    expect(r.relatorio.doModelo).toBe(5)
    expect(r.blocosFalhos).toBe(0)
  })

  it('bloco que falha nas retentativas fica com a heurística, sem derrubar o capítulo', async () => {
    const perguntar = vi.fn(async () => 'não é JSON')
    const r = await gerarElencoDoCapitulo({
      livroId: 'pg-1',
      nn: 1,
      idioma: 'pt',
      textos: TEXTOS,
      personagens: FICHA,
      perguntar,
      tentativas: 2,
    })
    expect(perguntar).toHaveBeenCalledTimes(2)
    expect(r.blocosFalhos).toBe(1)
    expect(r.elenco.frases).toHaveLength(TEXTOS.length)
    expect(r.relatorio.doModelo).toBe(0)
  })

  it('a fila nunca passa de 3 chamadas ao mesmo tempo', async () => {
    const fila = criarFila(3)
    let ativos = 0
    let pico = 0
    await Promise.all(
      Array.from({ length: 10 }, () =>
        fila(async () => {
          ativos += 1
          pico = Math.max(pico, ativos)
          await new Promise((r) => setTimeout(r, 5))
          ativos -= 1
        }),
      ),
    )
    expect(pico).toBe(3)
  })

  it('só CLI local: modelo desconhecido é recusado (nada de API paga)', () => {
    expect(() => perguntarPorCli('openai')).toThrow(/claude, agy ou nenhum/)
  })

  it('o ouro do repositório é pequeno demais para o portão: reprova por amostra, mesmo com modelo perfeito', async () => {
    const ouro = JSON.parse(readFileSync(join(process.cwd(), 'tests/fixtures/elenco/ouro.json'), 'utf8'))
    const perguntar = async (prompt: string) => {
      const texto = prompt.split('Frases:\n')[1]
      const passagem = ouro.passagens.find((p: { frases: { texto: string }[] }) =>
        texto.startsWith(`0: ${p.frases[0].texto}`),
      )
      return resposta(
        passagem.frases.map((f: { falante: string }, i: number) => ({
          indice: i,
          falante: f.falante === 'narrador' ? 'narrador' : 'personagem',
          nome: f.falante === 'narrador' ? null : f.falante,
          emocao: 'neutro',
          confianca: 0.95,
        })),
      )
    }
    const r = await avaliarOuro({ ouro, perguntar })
    for (const idioma of ['pt', 'en', 'es']) {
      expect(r[idioma].explicitas.taxa).toBe(1)
      expect(r[idioma].amostraSuficiente).toBe(false)
      expect(r[idioma].aprovado).toBe(false)
    }
  })
})

describe('gerarLivro com faixas de timbre', () => {
  const codificarFalso = async (wav: Uint8Array) => ({
    bytes: wav,
    sha256: createHash('sha256').update(wav).digest('hex'),
  })
  const frases = TEXTOS.map((texto) => ({ texto, fimDeParagrafo: false }))
  const base = criarSintetizadorFalso({ duracaoPorCaractereS: 0.05 })

  async function gerar(comElenco: boolean) {
    const vozes: string[] = []
    const sintetizador = {
      ...base,
      sintetizar: async (t: string, o: { voz: string; idioma: string }) => {
        vozes.push(o.voz)
        return base.sintetizar(t, o)
      },
    }
    const { elenco } = await montarElencoDoCapitulo({
      livroId: 'pg-1',
      nn: 1,
      idioma: 'pt',
      textos: TEXTOS,
      personagens: FICHA,
      bruto: {
        frases: [
          { indice: 1, falante: 'personagem', nome: 'Ana', emocao: 'neutro', confianca: 0.9 },
          { indice: 2, falante: 'personagem', nome: 'Bruno', emocao: 'neutro', confianca: 0.9 },
        ],
      },
    })
    const faixas = faixasDeTimbre(FICHA, ['F1', 'F2', 'F3', 'M1'], 'F1')
    const r = await gerarLivro({
      livroId: 'pg-1',
      idioma: 'pt',
      voz: 'F1',
      sintetizador,
      capitulos: [{ nn: 1, frases }],
      opcoes: {},
      pausas: { frase: 0.1, paragrafo: 0.2 },
      kbps: 32,
      saida: mkdtempSync(join(tmpdir(), 'elenco-')),
      licencaDoTexto: 'dominio-publico',
      classificacao: 'livre',
      codificar: codificarFalso,
      elenco: comElenco ? { faixas, porCapitulo: new Map([[1, elenco]]) } : undefined,
    })
    if (!r.publicado) throw new Error('não publicou')
    return { r: r as typeof r & { manifesto: ManifestoDeAudio; pastaDaVoz: string }, vozes, faixas }
  }

  it('cada falante sai com a voz da sua faixa e o manifesto declara o elenco', async () => {
    const { r, vozes, faixas } = await gerar(true)
    expect(r.publicado).toBe(true)
    expect(vozes[0]).toBe('F1')
    expect(vozes[1]).toBe(faixas.personagens.Ana)
    expect(vozes[2]).toBe(faixas.personagens.Bruno)
    expect(vozes[3]).toBe('F1')
    expect(r.manifesto.elenco).toBe(true)
    expect(r.manifesto.voz).toBe('F1-elenco')
    expect(r.pastaDaVoz.endsWith('/F1-elenco')).toBe(true)
    expect(r.manifesto.vozesDoElenco).toEqual(faixas.personagens)
    expect(validarManifesto(r.manifesto, 'pg-1').ok).toBe(true)
  })

  it('sem elenco, tudo na voz do livro e o manifesto não declara elenco', async () => {
    const { r, vozes } = await gerar(false)
    expect(new Set(vozes)).toEqual(new Set(['F1']))
    expect(r.manifesto.elenco).toBeUndefined()
    expect(r.manifesto.voz).toBe('F1')
  })

  it('vozesDoElenco sem elenco: true é recusado pelo validador', async () => {
    const { r } = await gerar(true)
    expect(validarManifesto({ ...r.manifesto, elenco: false }, 'pg-1').ok).toBe(false)
    expect(validarManifesto({ ...r.manifesto, vozesDoElenco: { Ana: 3 } }, 'pg-1').ok).toBe(false)
  })
})
