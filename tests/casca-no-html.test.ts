/** O MENU E O INÍCIO DESCEM JUNTO COM A ENTRADA (`scripts/vite/preCarregarCasca.ts`). */
import { existsSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { arquivosDaCasca, DA_CASCA } from '../scripts/vite/preCarregarCasca'

const pedaco = (fileName: string, modulo: string | null, imports: string[] = [], css: string[] = []) => ({
  type: 'chunk' as const,
  fileName,
  facadeModuleId: modulo && `/repo/${modulo}`,
  imports,
  viteMetadata: { importedCss: new Set(css) },
})

describe('pré-carga da casca', () => {
  it('os módulos citados existem (renomear um deles apagaria a pré-carga em silêncio)', () => {
    for (const m of DA_CASCA) expect(existsSync(m), m).toBe(true)
  })

  it('leva o JS da casca, o que ele importa e o CSS deles, uma vez cada; nada de outra tela', () => {
    const [menu, , inicio] = DA_CASCA
    const partes = [
      pedaco('assets/menu.js', menu, ['assets/comum.js'], ['assets/menu.css']),
      pedaco('assets/inicio.js', inicio, ['assets/comum.js'], ['assets/menu.css']),
      pedaco('assets/comum.js', null),
      pedaco('assets/Play.js', 'src/components/views/Play.tsx', [], ['assets/play.css']),
    ]
    const achados = arquivosDaCasca(Object.fromEntries(partes.map((p) => [p.fileName, p])))
    expect([...achados].sort()).toEqual(['assets/comum.js', 'assets/inicio.js', 'assets/menu.css', 'assets/menu.js'])
  })
})
