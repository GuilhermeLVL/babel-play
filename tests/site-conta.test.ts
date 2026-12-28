// @vitest-environment jsdom
import { readFileSync } from 'node:fs'

import { beforeEach, expect, it } from 'vitest'

const script = readFileSync('public/site/conta.js', 'utf8')
const rodar = () => {
  new Function(script)()
  return document.querySelector('.entrar')!.textContent
}
beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = '<header class="topo"><div class="entrar"><a>Entrar</a><a>Criar conta</a></div></header>'
})

it('sem sessão, ficam "Entrar" e "Criar conta"', () => {
  expect(rodar()).toBe('EntrarCriar conta')
})

it('conectado, o cabeçalho oferece só "Abrir o Frasy", nas duas formas em que o app guarda a sessão', () => {
  const sessao = JSON.stringify({ access_token: 'x', user: { is_anonymous: false } })
  localStorage.setItem('sb-abc-auth-token', sessao)
  expect(rodar()).toBe('Abrir o Frasy')
  expect(document.querySelector('.entrar a')!.getAttribute('href')).toBe('/app')
  document.querySelector('.entrar')!.innerHTML = '<a>Entrar</a>'
  localStorage.setItem('sb-abc-auth-token', 'base64-' + btoa(sessao))
  expect(rodar()).toBe('Abrir o Frasy')
})

it('o convidado (sessão anônima) e a sessão estragada continuam vendo os dois', () => {
  localStorage.setItem('sb-abc-auth-token', JSON.stringify({ access_token: 'x', user: { is_anonymous: true } }))
  expect(rodar()).toBe('EntrarCriar conta')
  localStorage.setItem('sb-abc-auth-token', 'base64-%%%')
  expect(rodar()).toBe('EntrarCriar conta')
})
