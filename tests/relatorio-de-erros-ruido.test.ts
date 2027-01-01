// @vitest-environment jsdom
/** O aviso do ResizeObserver não é erro e não viaja; um erro de verdade continua saindo. */
import { expect, it, vi } from 'vitest'

const apiFetch = vi.hoisted(() => vi.fn(async () => new Response('{}')))
vi.mock('../src/data/api', () => ({ apiFetch }))

import { instalarRelatorioDeErros } from '../src/lib/relatorioDeErros'

it('o aviso do ResizeObserver fica de fora, e o erro real é reportado', () => {
  instalarRelatorioDeErros()
  const disparar = (message: string) => window.dispatchEvent(new ErrorEvent('error', { message }))
  disparar('ResizeObserver loop completed with undelivered notifications.')
  disparar('ResizeObserver loop limit exceeded')
  expect(apiFetch).not.toHaveBeenCalled()
  disparar('x is not a function')
  expect(apiFetch).toHaveBeenCalledTimes(1)
})
