/**
 * A estimativa local de tom (`generoDoFalante`) e a escolha de voz por falante (`vozPorFalante`) — openspec
 * `interprete-vozes-por-falante`, 3.1 e 3.2. Sinais sintéticos: nenhum áudio de pessoa.
 */
import { describe, expect, it } from 'vitest'

import { estimarFalante, f0DoQuadro, faixaDoF0 } from '../src/core/voz/generoDoFalante'
import { criarVozPorFalante, type VozDoCatalogo, vozMaisParecida } from '../src/core/voz/vozPorFalante'

const TAXA = 16000

/** Um "vogal" sintética: o fundamental e quatro harmônicos que decaem, com tremor suave de amplitude. */
function voz(f0: number, segundos: number, taxa = TAXA): Float32Array {
  const n = Math.round(segundos * taxa)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / taxa
    let s = 0
    for (let h = 1; h <= 5; h++) s += Math.sin(2 * Math.PI * f0 * h * t) / h
    out[i] = 0.2 * s * (0.9 + 0.1 * Math.sin(2 * Math.PI * 4 * t))
  }
  return out
}

describe('estimarFalante (YIN)', () => {
  it.each([
    [110, 'grave', 'masculino'],
    [220, 'aguda', 'feminino'],
    [170, 'media', 'indeterminado'],
  ] as const)('sinal de %d Hz: faixa %s, rótulo %s', (f0, faixa, genero) => {
    const e = estimarFalante(voz(f0, 3), TAXA)
    expect(e.f0Hz).toBeGreaterThan(f0 * 0.97)
    expect(e.f0Hz).toBeLessThan(f0 * 1.03)
    expect(e).toMatchObject({ faixa, genero })
    expect(e.confianca).toBeGreaterThan(0.9)
  })

  it('menos de 1,5 s de fala com voz: indeterminado, com a confiança parcial', () => {
    const e = estimarFalante(voz(220, 1), TAXA)
    expect(e).toMatchObject({ f0Hz: null, genero: 'indeterminado', faixa: 'indeterminada' })
    expect(e.confianca).toBeGreaterThan(0)
    expect(e.confianca).toBeLessThan(0.5)
  })

  it('silêncio e ruído quase nulo: sem voz', () => {
    expect(estimarFalante(new Float32Array(TAXA * 3), TAXA).f0Hz).toBeNull()
    const ruido = new Float32Array(TAXA * 3).map(() => (Math.random() - 0.5) * 0.002)
    expect(estimarFalante(ruido, TAXA).genero).toBe('indeterminado')
  })

  it('funciona em 48 kHz (a taxa do microfone) e ignora o que passa de 6 s', () => {
    expect(estimarFalante(voz(120, 2, 48000), 48000).genero).toBe('masculino')
    const longo = voz(220, 10)
    expect(estimarFalante(longo, TAXA).quadros).toBeLessThanOrEqual(6 / 0.02)
  })

  it('a mediana segura um trecho curto de outro tom no meio da fala', () => {
    const a = voz(210, 3)
    a.set(voz(105, 0.4), TAXA)
    expect(estimarFalante(a, TAXA).genero).toBe('feminino')
  })

  it('as bordas das faixas: 155 e 185 Hz ainda são indeterminados', () => {
    expect(faixaDoF0(154.9).genero).toBe('masculino')
    expect(faixaDoF0(155).genero).toBe('indeterminado')
    expect(faixaDoF0(185).genero).toBe('indeterminado')
    expect(faixaDoF0(185.1).genero).toBe('feminino')
  })

  it('um quadro curto demais não estoura', () => {
    expect(f0DoQuadro(new Float32Array(10), 0, 10, TAXA)).toBeNull()
  })
})

const v = (id: string, genero: VozDoCatalogo['genero'], tomHz?: number): VozDoCatalogo => ({
  id,
  nome: id,
  genero,
  idioma: 'en',
  motor: 'm',
  ...(tomHz ? { tomHz } : {}),
})
const CATALOGO = [v('Ana', 'feminina'), v('Bia', 'feminina'), v('Caio', 'masculina'), v('Davi', 'masculina')]
const est = (genero: 'masculino' | 'feminino' | 'indeterminado', f0: number | null, confianca = 1) =>
  ({ f0Hz: f0, genero, faixa: 'media', confianca, quadros: 100 }) as const

describe('vozPorFalante', () => {
  const novo = (desligado = false) => criarVozPorFalante({ catalogo: () => CATALOGO, desligado: () => desligado })

  it('sem medição: a voz de sempre', () => {
    expect(novo().vozDoLado('meu', 'en')).toEqual({ voz: null, rotulo: 'padrao' })
  })

  it('o gênero estimado fixa uma voz do mesmo gênero, "aproximada", e ela não muda mais', () => {
    const s = novo()
    s.registrarEstimativa('outro', est('feminino', 220))
    expect(s.vozDoLado('outro', 'en')).toMatchObject({ voz: { id: 'Ana' }, rotulo: 'aproximada' })
    s.registrarEstimativa('outro', est('masculino', 100))
    expect(s.vozDoLado('outro', 'en').voz?.id).toBe('Ana')
    expect(s.precisaMedir('outro')).toBe(false)
    expect(s.vozDoLado('meu', 'en').rotulo).toBe('padrao')
  })

  it('indeterminado ou pouco confiável não fixa; vale até 3 tentativas', () => {
    const s = novo()
    s.registrarEstimativa('meu', est('indeterminado', 170))
    s.registrarEstimativa('meu', est('feminino', 200, 0.3))
    expect(s.precisaMedir('meu')).toBe(true)
    s.registrarEstimativa('meu', est('indeterminado', 170))
    expect(s.precisaMedir('meu')).toBe(false)
    s.registrarEstimativa('meu', est('feminino', 220))
    expect(s.vozDoLado('meu', 'en')).toEqual({ voz: null, rotulo: 'padrao' })
  })

  it('a escolha manual vence, fica fixa e se diz "escolhida"', () => {
    const s = novo()
    s.registrarEstimativa('meu', est('feminino', 220))
    s.escolher('meu', 'Davi')
    expect(s.vozDoLado('meu', 'en')).toMatchObject({ voz: { id: 'Davi' }, rotulo: 'escolhida' })
    s.registrarEstimativa('meu', est('feminino', 220))
    expect(s.vozDoLado('meu', 'en').voz?.id).toBe('Davi')
    expect(s.precisaMedir('meu')).toBe(false)
    s.usarAutomatica('meu')
    expect(s.vozDoLado('meu', 'en').rotulo).toBe('aproximada')
  })

  it('"a voz de sempre" escolhida de propósito vence a automática', () => {
    const s = novo()
    s.registrarEstimativa('meu', est('feminino', 220))
    s.escolher('meu', null)
    expect(s.vozDoLado('meu', 'en')).toEqual({ voz: null, rotulo: 'padrao' })
  })

  it('manual de uma voz que não existe no idioma não vira outra voz', () => {
    const s = novo()
    s.escolher('meu', 'Fantasma')
    expect(s.vozDoLado('meu', 'en')).toEqual({ voz: null, rotulo: 'padrao' })
  })

  it('catálogo sem voz do gênero: diz que não há voz parecida', () => {
    const s = criarVozPorFalante({ catalogo: () => [v('Ana', 'feminina')] })
    s.registrarEstimativa('outro', est('masculino', 100))
    expect(s.vozDoLado('outro', 'en')).toEqual({ voz: null, rotulo: 'sem-parecida' })
  })

  it('"Sempre a mesma voz" desliga tudo, até a escolha manual', () => {
    const s = novo(true)
    s.escolher('meu', 'Davi')
    s.registrarEstimativa('meu', est('feminino', 220))
    expect(s.precisaMedir('meu')).toBe(false)
    expect(s.vozDoLado('meu', 'en')).toEqual({ voz: null, rotulo: 'padrao' })
  })

  it('esquecer apaga a sessão', () => {
    const s = novo()
    s.registrarEstimativa('meu', est('feminino', 220))
    s.esquecer()
    expect(s.vozDoLado('meu', 'en').rotulo).toBe('padrao')
    expect(s.precisaMedir('meu')).toBe(true)
  })

  it('o tom médio do catálogo desempata: a voz de tom mais próximo', () => {
    const c = [v('Grave', 'feminina', 170), v('Aguda', 'feminina', 240)]
    expect(vozMaisParecida(c, 'feminino', 235)?.id).toBe('Aguda')
    expect(vozMaisParecida(c, 'feminino', 175)?.id).toBe('Grave')
    expect(vozMaisParecida(c, 'feminino', null)?.id).toBe('Grave')
  })
})
