// @vitest-environment jsdom
/** O PAINEL DOS CRÉDITOS DE USO: valor livre, o que ele rende, o bônus, o aviso do Premium e a devolução honesta. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CREDITOS_DE_USO } from '../src/core/planos'

const api = vi.hoisted(() => ({ ler: vi.fn(), comprar: vi.fn(), estornar: vi.fn() }))
vi.mock('../src/data/rotas/creditosDeUso', () => ({
  lerCreditosDeUso: api.ler,
  comprarCreditosDeUso: api.comprar,
  estornarCreditosDeUso: api.estornar,
}))

const resumo = (over: Record<string, unknown> = {}) => ({
  ok: true,
  tabela: CREDITOS_DE_USO.valorLivre,
  podeComprar: true,
  precoDoPlanoCentavos: 1990,
  premium: { precoCentavos: 1990, minutosMes: 1200 },
  saldo: { total: 0, comprado: 0, mesada: 0 },
  permite: null,
  estornaveis: [],
  extrato: [],
  vendaAberta: true,
  ...over,
})
async function abrir(over: Record<string, unknown> = {}) {
  api.ler.mockResolvedValue(resumo(over))
  const { default: Painel } = await import('../src/components/views/planos/PainelDeCreditosDeUso')
  render(<Painel />)
  await screen.findByTestId('painel-de-creditos-de-uso')
}
const campo = () => screen.getByLabelText(/Quanto você quer colocar/) as HTMLInputElement
const rende = () => screen.getByTestId('rende-dos-creditos').textContent

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('comprar', () => {
  it('abre no menor valor, mostra o que rende e as três faixas, sem contagem regressiva', async () => {
    await abrir()
    expect(campo().value).toBe('10')
    expect(rende()).toMatch(/100 créditos, ou 100 min/)
    expect(screen.getByTestId('faixas-de-bonus').querySelectorAll('li')).toHaveLength(3)
    fireEvent.change(campo(), { target: { value: '37' } })
    expect(rende()).toMatch(/407 créditos \(370 pagos e 37 de bônus\)/)
    fireEvent.click(screen.getByRole('button', { name: /R\$\s?100/ }))
    expect(rende()).toMatch(/1300 créditos \(1000 pagos e 300 de bônus\)/)
    expect(document.body.textContent).not.toMatch(/só hoje|últim[oa]s (dias|horas|vagas)|acaba em|aproveite/i)
  })

  it('manda só os reais ao servidor; valor fora do intervalo trava o botão', async () => {
    api.comprar.mockResolvedValue({ ok: true, linkDePagamento: null })
    await abrir()
    fireEvent.change(screen.getByLabelText('Nome completo'), { target: { value: 'Ana Silva' } })
    fireEvent.change(screen.getByLabelText('CPF'), { target: { value: '123.456.789-09' } })
    const botao = screen.getByRole('button', { name: 'Ir para o pagamento' }) as HTMLButtonElement
    for (const ruim of ['9', '201', '', '19.9']) {
      fireEvent.change(campo(), { target: { value: ruim } })
      expect(botao.disabled, ruim).toBe(true)
    }
    fireEvent.change(campo(), { target: { value: '60' } })
    fireEvent.click(botao)
    expect(api.comprar).toHaveBeenCalledWith({ reais: 60, forma: 'pix', nome: 'Ana Silva', cpfCnpj: '12345678909' })
  })
})

describe('o aviso do Premium', () => {
  it('quem está no Premium não vê; no plano mais barato, aparece quando a compra custa a mensalidade', async () => {
    await abrir()
    fireEvent.change(campo(), { target: { value: '200' } })
    expect(screen.queryByTestId('premium-compensa')).toBeNull()
    cleanup()
    await abrir({ precoDoPlanoCentavos: 990 })
    expect(screen.queryByTestId('premium-compensa')).toBeNull()
    fireEvent.change(campo(), { target: { value: '20' } })
    expect(screen.getByTestId('premium-compensa').textContent).toMatch(/19,90 por mês, com até 20 h/)
  })

  it('no Grátis compra sem plano, vê o Premium e, com a permissão, escolhe o nível; abre na rápida', async () => {
    await abrir({ gratis: true, permite: true, precoDoPlanoCentavos: null })
    expect(screen.getByText(/sem plano e sem mensalidade/)).toBeTruthy()
    expect(screen.getByTestId('premium-compensa')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ir para o pagamento' })).toBeTruthy()
    expect((screen.getByLabelText(/Rápida: 1 crédito/) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByLabelText(/Nuance: 2 créditos/))
    expect((screen.getByLabelText(/Nuance: 2 créditos/) as HTMLInputElement).checked).toBe(true)
    expect(localStorage.getItem('babel.creditos.nivel')).toContain('nuance')
  })

  it('no Grátis sem a permissão dada, nada é gasto e o nível nem aparece', async () => {
    await abrir({ gratis: true, permite: null, precoDoPlanoCentavos: null })
    expect(screen.getByText(/nada é gasto/)).toBeTruthy()
    expect(screen.queryByLabelText(/Nuance/)).toBeNull()
  })

  it('durante o teste do Premium não há compra', async () => {
    await abrir({ podeComprar: false, precoDoPlanoCentavos: null })
    expect(screen.getByText(/quando o teste terminar/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Ir para o pagamento' })).toBeNull()
  })
})

describe('pedir de volta', () => {
  it.each([
    [true, /Pronto\. Devolvemos/],
    [false, /está em processamento/],
  ])('devolvido = %s', async (devolvido, texto) => {
    api.estornar.mockResolvedValue({ ok: true, creditos: 100, valorCentavos: 1000, devolvido })
    await abrir({ estornaveis: [{ pedidoId: 'p1', creditos: 100, valorCentavos: 1000, ateEm: 0 }] })
    fireEvent.click(screen.getByRole('button', { name: 'Pedir de volta' }))
    expect(await screen.findByText(texto)).toBeTruthy()
  })
})
