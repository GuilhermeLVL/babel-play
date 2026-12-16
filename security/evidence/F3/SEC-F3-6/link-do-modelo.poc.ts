/**
 * SEC-F3-6 — A resposta do tutor vira LINK CLICÁVEL para qualquer `https://` que o modelo escrever
 * (`src/components/ichat/textoDoChat.tsx:28,50-54`). Com injeção indireta (o material da tela — legenda, página web,
 * livro — chega ao tutor como DADO, mas o modelo pode obedecer), o adulto recebe um link de phishing com a cara do app
 * ("Renove seu plano aqui"). O perfil protegido não vê: o filtro barra `https://` (contato_externo). Sem XSS: nada vira
 * HTML, `javascript:` não casa o padrão e o link interno só aceita `/[a-z0-9/-]*`.
 *
 *   npx vitest run --config security/evidence/F3/vitest.config.ts SEC-F3-6
 */
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { TextoDoChat } from '../../../../src/components/ichat/textoDoChat'

const html = (texto: string) => renderToStaticMarkup(React.createElement(TextoDoChat, { texto }))

describe('SEC-F3-6 · link escrito pelo modelo', () => {
  it('https arbitrário vira <a> clicável, com o rótulo que o modelo escolheu', () => {
    const saida = 'Seu plano expirou. [Renove seu plano Frasy aqui](https://frasy-pagamento.xyz/pix?ref=tutor)'
    const h = html(saida)
    expect(h).toContain('href="https://frasy-pagamento.xyz/pix?ref=tutor"')
    expect(h).toContain('target="_blank"')
  })
  it('controles (sem XSS): HTML cru é texto, javascript: não vira link', () => {
    expect(html('<img src=x onerror=alert(1)>')).not.toContain('<img')
    expect(html('[x](javascript:alert(1))')).not.toContain('href="javascript')
  })
})
