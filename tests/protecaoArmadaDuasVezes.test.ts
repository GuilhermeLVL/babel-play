import { expect, it } from 'vitest'

import { aguardarProtecao, armarProtecao, definirProtecao } from '../src/lib/protecaoDoMenor'

it('armar de novo antes da resposta não prende quem já esperava até o teto', async () => {
  armarProtecao()
  const t0 = Date.now()
  const primeiro = aguardarProtecao(1500)
  armarProtecao()
  const segundo = aguardarProtecao(1500)
  definirProtecao(null)
  await Promise.all([primeiro, segundo])
  expect(Date.now() - t0).toBeLessThan(500)
})
