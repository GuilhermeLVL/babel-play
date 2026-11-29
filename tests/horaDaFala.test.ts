import { describe, expect, it } from 'vitest'

import { horaDaFala } from '../src/lib/legendas/horaDaFala'

describe('horaDaFala', () => {
  const ms = new Date(2026, 10, 29, 1, 45, 32).getTime()
  it('pt-BR: 24 h, sem segundos e sem AM/PM', () => {
    expect(horaDaFala(ms, 'pt-BR')).toBe('01:45')
    expect(horaDaFala(new Date(2026, 10, 29, 13, 5, 9).getTime(), 'pt-BR')).toBe('13:05')
  })
  it('en: formato local, sem segundos', () => {
    const esperado = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit' }).format(new Date(ms))
    expect(horaDaFala(ms, 'en')).toBe(esperado)
    expect(horaDaFala(ms, 'en')).not.toMatch(/:\d\d:\d\d/)
  })
  it('sem hora, vazio; idioma inválido não quebra', () => {
    expect(horaDaFala(undefined, 'pt-BR')).toBe('')
    expect(horaDaFala(ms, 'xx-invalido-!!')).toMatch(/1:45|01:45/)
  })
})
