/**
 * A MATRIZ DE PLANOS É SEMPRE EXPLÍCITA (revisão de segurança da economia de uso, 28/11/2026). Regra estática, pela AST do
 * TypeScript, sobre `src/`, `server/`, `scripts/`, `tests/` e `worker.ts`:
 *
 *  1. Toda chamada de `planoPeloPagamento`, `valoresCobraveis`, `planosEmBreve`, `definicaoDoPlano` e `planoPagoMaisBarato` passa a
 *     VERSÃO da matriz (o 2º argumento; o 1º em `planoPagoMaisBarato`). O tipo já exige; esta trava pega `as never`, `any` e
 *     reexports que contornem o tipo.
 *  2. O corpo dessas funções (e de `encerradoPelaV5`), em `src/core/planos.ts`, nunca lê `PLAN_MATRIX` nem a versão da vitrine:
 *     elas decidem dinheiro e cota pela versão recebida.
 *  3. O SERVIDOR (`server/`, `worker.ts`, `server.ts`) não importa `PLAN_MATRIX`, `definirMatrizDaVitrine`, `matrizDaVitrine`, nem os
 *     ajudantes da tela que leem a vitrine (`precoDoPlano`, `horasDeTranscricao`, `horasDoUsoJusto`, `armazenamentoEmTexto`,
 *     `src/core/oQueOPlanoTem`): no servidor não existe matriz global.
 *  4. Só o cache de flags do navegador (`src/lib/flagsCache.ts`), o simulador de linha de comando e os testes mudam a vitrine.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..', '..')
const PASTAS = ['src', 'server', 'scripts', 'tests']
const AVULSOS = ['worker.ts', 'server.ts']
const IGNORAR = new Set(['node_modules', 'dist', 'dist-server', 'foliate', 'vendor'])

function arquivos(): string[] {
  const saida: string[] = []
  const andar = (dir: string) => {
    for (const nome of readdirSync(dir)) {
      if (IGNORAR.has(nome)) continue
      const p = path.join(dir, nome)
      if (statSync(p).isDirectory()) andar(p)
      else if (/\.(ts|tsx|mts)$/.test(nome) && !nome.endsWith('.d.ts')) saida.push(p)
    }
  }
  for (const d of PASTAS) andar(path.join(RAIZ, d))
  for (const f of AVULSOS) saida.push(path.join(RAIZ, f))
  return saida
}

const rel = (p: string) => path.relative(RAIZ, p).split(path.sep).join('/')
/* O texto é lido uma vez; a AST só é montada para quem menciona o nome procurado (são ~3 mil arquivos: montar todas
   passava do tempo do teste na CI com cobertura). O filtro por texto não perde nada: sem o nome no texto, não há chamada. */
const textos = new Map<string, string>()
const texto = (p: string): string => {
  let t = textos.get(p)
  if (t === undefined) textos.set(p, (t = readFileSync(p, 'utf8')))
  return t
}
const menciona = (p: string, nomes: readonly string[]) => nomes.some((n) => texto(p).includes(n))
const fonte = (p: string) =>
  ts.createSourceFile(p, texto(p), ts.ScriptTarget.Latest, true, p.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)

/** Quantos argumentos a função de dinheiro/cota exige, no mínimo (a versão incluída). */
const ARGUMENTOS_MINIMOS: Record<string, number> = {
  planoPeloPagamento: 2,
  valoresCobraveis: 2,
  planosEmBreve: 2,
  definicaoDoPlano: 2,
  planoPagoMaisBarato: 1,
}

const PROIBIDOS_NO_SERVIDOR = new Set([
  'PLAN_MATRIX',
  'definirMatrizDaVitrine',
  'matrizDaVitrine',
  'precoDoPlano',
  'horasDeTranscricao',
  'horasDoUsoJusto',
  'armazenamentoEmTexto',
])

const ehDoServidor = (r: string) => r.startsWith('server/') || r === 'worker.ts' || r === 'server.ts'

function visitar(no: ts.Node, f: (n: ts.Node) => void): void {
  f(no)
  ts.forEachChild(no, (filho) => visitar(filho, f))
}

const nomeChamado = (c: ts.CallExpression): string | null => {
  let e: ts.Expression = c.expression
  /* `(f as any)(x)`, `f!(x)`, `(<any>f)(x)`: o contorno do tipo não esconde a chamada. */
  while (
    ts.isParenthesizedExpression(e) ||
    ts.isAsExpression(e) ||
    ts.isNonNullExpression(e) ||
    ts.isTypeAssertionExpression(e)
  )
    e = e.expression
  if (ts.isIdentifier(e)) return e.text
  if (ts.isPropertyAccessExpression(e)) return e.name.text
  return null
}

describe('a matriz de planos é explícita (regra estática)', { timeout: 120_000 }, () => {
  const todos = arquivos()

  it('toda chamada das funções de dinheiro/cota passa a versão da matriz', () => {
    const faltando: string[] = []
    for (const p of todos) {
      if (!menciona(p, Object.keys(ARGUMENTOS_MINIMOS))) continue
      const sf = fonte(p)
      visitar(sf, (n) => {
        if (!ts.isCallExpression(n)) return
        const nome = nomeChamado(n)
        if (!nome || !(nome in ARGUMENTOS_MINIMOS)) return
        const temSpread = n.arguments.some((a) => ts.isSpreadElement(a))
        if (temSpread || n.arguments.length < ARGUMENTOS_MINIMOS[nome]) {
          const { line } = sf.getLineAndCharacterOfPosition(n.getStart())
          faltando.push(`${rel(p)}:${line + 1} ${nome}(${n.arguments.length} arg.)`)
        }
      })
    }
    expect(faltando, 'chamadas sem a versão da matriz').toEqual([])
  })

  it('o corpo das funções de dinheiro/cota não lê PLAN_MATRIX nem a vitrine', () => {
    const p = path.join(RAIZ, 'src/core/planos.ts')
    const sf = fonte(p)
    const alvos = new Set([...Object.keys(ARGUMENTOS_MINIMOS), 'encerradoPelaV5', 'quotasQueNaoMudam'])
    const vistos = new Set<string>()
    const lidos: string[] = []
    visitar(sf, (n) => {
      if (!ts.isFunctionDeclaration(n) || !n.name || !alvos.has(n.name.text) || !n.body) return
      vistos.add(n.name.text)
      visitar(n.body, (m) => {
        if (
          ts.isIdentifier(m) &&
          (m.text === 'PLAN_MATRIX' || m.text === 'versaoDaVitrine' || m.text === 'matrizDaVitrine')
        )
          lidos.push(`${n.name!.text} lê ${m.text}`)
      })
    })
    expect([...vistos].sort()).toEqual([...alvos].sort())
    expect(lidos).toEqual([])
  })

  it('o servidor não importa a matriz da tela nem os ajudantes que a leem', () => {
    const achados: string[] = []
    for (const p of todos) {
      const r = rel(p)
      if (!ehDoServidor(r) || !menciona(p, ['core/planos', 'oQueOPlanoTem'])) continue
      const sf = fonte(p)
      for (const st of sf.statements) {
        if (!ts.isImportDeclaration(st) && !ts.isExportDeclaration(st)) continue
        const modulo = st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? st.moduleSpecifier.text : ''
        if (/core\/oQueOPlanoTem$/.test(modulo)) achados.push(`${r}: importa ${modulo}`)
        if (!/core\/planos$/.test(modulo)) continue
        const nomes: string[] = []
        if (ts.isImportDeclaration(st)) {
          const b = st.importClause?.namedBindings
          if (b && ts.isNamedImports(b)) nomes.push(...b.elements.map((e) => (e.propertyName ?? e.name).text))
          if (b && ts.isNamespaceImport(b)) nomes.push('* (namespace)')
        } else if (st.exportClause && ts.isNamedExports(st.exportClause)) {
          nomes.push(...st.exportClause.elements.map((e) => (e.propertyName ?? e.name).text))
        } else nomes.push('* (reexport)')
        for (const n of nomes) if (PROIBIDOS_NO_SERVIDOR.has(n) || n.startsWith('*')) achados.push(`${r}: ${n}`)
      }
    }
    expect(achados).toEqual([])
  })

  it('só o cache de flags do navegador, o simulador e os testes mudam a vitrine', () => {
    const permitidos = new Set(['src/core/planos.ts', 'src/lib/flagsCache.ts', 'scripts/ia/simular-custo.ts'])
    const achados: string[] = []
    for (const p of todos) {
      const r = rel(p)
      if (permitidos.has(r) || r.startsWith('tests/') || !menciona(p, ['definirMatrizDaVitrine'])) continue
      visitar(fonte(p), (n) => {
        if (ts.isCallExpression(n) && nomeChamado(n) === 'definirMatrizDaVitrine') achados.push(r)
      })
    }
    expect(achados).toEqual([])
  })
})
