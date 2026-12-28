/**
 * CARACTERIZACAO — o visual em `PUT /api/settings`, por HTTP, no modo self-host.
 *
 * Ate 27/12/2026 o servidor conferia a posse dos cosmeticos e respondia 403. A Loja saiu
 * (`openspec/changes/estilo-unico`): tudo do Estilo e de todos, e o blob `ui` passa direto.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { CATALOGO_DA_LOJA } from '../../src/core/loja'
import { type AppDeTeste, resposta, semear, subirApp } from './_app'

const DONO = 'local-owner'

// caracterizacao: comportamento atual, nao desejado — GET e PUT /api/settings devolvem `ui` como a
// STRING JSON gravada na coluna, e nao como objeto; quem le precisa fazer o parse do lado de ca
const uiDe = (corpo: { ui: unknown }): Record<string, unknown> => JSON.parse(String(corpo.ui))

describe('PUT /api/settings — o visual e livre (modo self-host)', () => {
  let s: AppDeTeste
  const LIVRE = CATALOGO_DA_LOJA.find((i) => i.id === 'tema-babel')!

  beforeAll(async () => {
    s = await subirApp({ modo: 'self-host' })
    await semear(s, DONO)
  })
  afterAll(async () => {
    await s.encerrar()
  })

  it('conta nova, sem nivel nem Seeds: qualquer item do catalogo entra com 200', async () => {
    const campos = { tema: 'theme', particulas: 'particulas', rastro: 'rastro', fonte: 'fonte' } as const
    for (const [tipo, campo] of Object.entries(campos)) {
      for (const item of CATALOGO_DA_LOJA.filter((i) => i.tipo === tipo)) {
        const r = await s.put('/api/settings', { ui: { [campo]: item.alvo } })
        expect(r.status, item.id).toBe(200)
        expect(uiDe(await r.json())[campo], item.id).toBe(item.alvo)
      }
    }
  })

  it('a forma do settings gravado', async () => {
    const r = await s.put('/api/settings', { ui: { theme: LIVRE.alvo } })
    expect(r.status).toBe(200)
    const corpo = await r.clone().json()
    expect(typeof corpo.ui).toBe('string')
    expect(uiDe(corpo)).toMatchObject({ theme: LIVRE.alvo })
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/put.settings.tema-livre.json',
    )
  })

  it('alvo fora do catalogo passa', async () => {
    // caracterizacao: comportamento atual — um `theme` inexistente e gravado sem recusa
    const r = await s.put('/api/settings', { ui: { theme: 'tema-que-nao-existe' } })
    expect(r.status).toBe(200)
    expect(uiDe(await r.json())).toMatchObject({ theme: 'tema-que-nao-existe' })
  })

  it('campos do blob que nao sao item passam direto', async () => {
    const r = await s.put('/api/settings', { ui: { onboarded: true, goal: 'jogos', plan: 'pro' } })
    expect(r.status).toBe(200)
  })
})
