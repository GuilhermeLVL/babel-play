/**
 * AS FONTES SÃO DO PRÓPRIO SITE (03/10/2026) — NADA VAI AO GOOGLE FONTS.
 *
 * Antes, o `index.html` pedia 14 famílias a `fonts.googleapis.com`: o Google recebia o IP e o
 * user-agent de cada visitante (LGPD) e a página esperava uma origem de fora para pintar texto.
 * Agora as famílias de base saem de `src/styles/fontes/base.css` (pacotes `@fontsource`, subsets
 * latin e latin-ext) e as de tema/skin carregam sob demanda (`src/lib/fontesDosTemas.ts`).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { aplicarUrlPublica } from '../scripts/vite/urlPublica'
import { FONTES_POR_FONTE, FONTES_POR_TEMA } from '../src/lib/fontesDosTemas'

const HTML = readFileSync('index.html', 'utf8')
const CSS = readFileSync('src/index.css', 'utf8')
const HEADERS = readFileSync('scripts/vite/_headers.base', 'utf8')
/** As de base e as de tema (`fontes/temas/`). */
const folhas = (dir: string) => (readdirSync(dir, { recursive: true }) as string[]).filter((a) => a.endsWith('.css'))
const GOOGLE = /fonts\.(googleapis|gstatic)\.com/

describe('sem Google Fonts', () => {
  it('index.html e o modelo do _headers não citam as origens do Google Fonts', () => {
    expect(HTML).not.toMatch(GOOGLE)
    expect(HEADERS).not.toMatch(GOOGLE)
  })

  it('nem o CSS do app, nem os @font-face próprios, usam @import de fora ou url https', () => {
    expect(CSS).not.toMatch(GOOGLE)
    const dir = 'src/styles/fontes'
    for (const arq of folhas(dir)) {
      const css = readFileSync(`${dir}/${arq}`, 'utf8')
      expect(css, arq).not.toMatch(/https?:\/\//)
      expect(css, arq).toContain('font-display: swap')
    }
  })

  it('a troca da URL pública não reintroduz nada', () => {
    expect(aplicarUrlPublica(HTML, undefined)).not.toMatch(GOOGLE)
  })
})

describe('as fontes de base e as de tema existem no próprio site', () => {
  const base = readFileSync('src/styles/fontes/base.css', 'utf8')

  it('base.css traz Inter, Archivo, IBM Plex Mono e Silkscreen, só em latin e latin-ext', () => {
    for (const familia of ['Inter', 'Archivo', 'IBM Plex Mono', 'Silkscreen'])
      expect(base).toContain(`font-family: '${familia}'`)
    expect(base).not.toMatch(/cyrillic|greek|vietnamese/)
  })

  it('todo @font-face aponta para um arquivo que existe no pacote instalado', () => {
    for (const arq of folhas('src/styles/fontes')) {
      const css = readFileSync(`src/styles/fontes/${arq}`, 'utf8')
      for (const [, caminho] of css.matchAll(/url\(([^)]+)\)/g)) {
        expect(existsSync(`node_modules/${caminho}`), `${arq}: ${caminho}`).toBe(true)
      }
    }
  })

  it('cada pacote de tema/skin tem o seu CSS, e as famílias de base não se repetem neles', () => {
    const usados = new Set([...Object.values(FONTES_POR_TEMA), ...Object.values(FONTES_POR_FONTE)].flat())
    /* a folha dos temas em bolinhas usa o mesmo carregador e não é fonte */
    usados.delete('bolinhas')
    usados.delete('emForma')
    for (const p of usados) expect(existsSync(`src/styles/fontes/${p}.css`), p).toBe(true)
    for (const p of usados)
      expect(readFileSync(`src/styles/fontes/${p}.css`, 'utf8')).not.toContain("font-family: 'Inter'")
  })
})

describe('preload das fontes críticas', () => {
  /* Só a Geist (28/12/2026): é a letra do visual de fábrica, logo a do texto do LCP; as outras disputavam a banda com ele no 4G lento. */
  it('acha só a Geist latin no bundle e ignora as demais (a Inter e a Archivo inclusive)', async () => {
    const { fontesCriticas } = await import('../scripts/vite/preCarregarFontes')
    const asset = (fileName: string) => ({ type: 'asset' as const, fileName })
    const achados = fontesCriticas({
      a: asset('assets/archivo-latin-wght-normal-AbC123.woff2'),
      b: asset('assets/geist-latin-ext-wght-normal-ZZZ.woff2'),
      c: asset('assets/geist-latin-wght-normal-BgDaEnEv.woff2'),
      d: asset('assets/inter-latin-wght-normal-Q.woff2'),
      e: { type: 'chunk' as const, fileName: 'assets/geist-latin-wght-normal-X.woff2' },
    })
    expect(achados).toEqual(['assets/geist-latin-wght-normal-BgDaEnEv.woff2'])
  })
})

/**
 * RESERVA DE MÉTRICA (auditoria de 14/12/2026): com `font-display: swap` o primeiro desenho sai na fonte do
 * sistema; sem um fallback com as medidas da Inter e da Archivo, o texto quebrava em outro ponto quando a fonte
 * chegava e o /app inteiro pulava (CLS 0,9 na primeira visita).
 */
describe('fallbacks com a métrica das fontes de base', () => {
  const base = readFileSync('src/styles/fontes/base.css', 'utf8')

  it.each(['Inter Fallback', 'Archivo Fallback', 'IBM Plex Mono Fallback'])(
    '%s existe, com size-adjust e alturas',
    (nome) => {
      const blocos = base.split('@font-face').filter((b) => b.includes(`font-family: '${nome}'`))
      expect(blocos.length, nome).toBeGreaterThan(0)
      for (const b of blocos) {
        expect(b).toMatch(/src: local\(/)
        expect(b).toMatch(/size-adjust: \d/)
        expect(b).toMatch(/ascent-override: \d/)
        expect(b).toMatch(/descent-override: \d/)
      }
    },
  )

  it('toda pilha que começa pela Inter ou pela Archivo traz o fallback logo depois', () => {
    for (const arq of ['src/index.css', 'src/styles/temas-v2.css']) {
      const css = readFileSync(arq, 'utf8')
      for (const [, pilha] of css.matchAll(/--font-(?:display|body)-val:\s*([^;]+);/g)) {
        const primeira = pilha.split(',')[0].trim().replace(/['"]/g, '')
        if (primeira !== 'Inter' && primeira !== 'Archivo') continue
        expect(pilha, `${arq}: ${pilha}`).toMatch(new RegExp(`['"]${primeira} Fallback['"]`))
      }
    }
  })
})
