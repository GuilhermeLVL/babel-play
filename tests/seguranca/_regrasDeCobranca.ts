/**
 * AS DUAS REGRAS ESTÁTICAS DE DINHEIRO E COTA (revisão de segurança da onda A, 29/11/2026), lidas pela AST do TypeScript. São
 * funções puras sobre o TEXTO de um arquivo, para o teste poder plantar uma violação e conferir que a regra acusa.
 *
 * REGRA 1, DEVOLUÇÃO EXIGE RESERVA CONFIRMADA. Num bloco `finally`, toda chamada que devolve cota ou dinheiro (`estornar*`,
 * `refund*`, `devolver*`, `.estornar()`, `.devolver()`) tem de ser condicionada a uma MARCA (`if (marca) ...`), ou ser chamada
 * no próprio objeto da reserva (`reserva?.estornar()`). E toda atribuição que LIGA a marca (valor que não é `false`, `0`, `null`
 * ou `undefined`) tem de acontecer só depois de a reserva ter dado certo:
 *   - dentro de um `if` cuja condição lê o resultado de uma reserva (`.cabe`, `.ok`, uma chamada `reserv*`, ou uma variável
 *     iniciada por uma chamada `reserv*`/`cobrir*`/`debitar*`), ou
 *   - depois, no mesmo bloco, de uma GUARDA assim cujo ramo termina em `return`/`throw`, ou
 *   - com o próprio resultado da reserva do lado direito (`marca = await reservar...()`).
 * Foi assim que a recusa da ordem de consumo do STT devolvia segundos que nunca tinham sido reservados.
 *
 * REGRA 2, A DECISÃO DE COBRANÇA LÊ O STATUS NA TRANSAÇÃO QUE O ALTERA. Numa função que abre `emTransacao(...)`, nenhum
 * `x.status` de um valor lido ANTES da transação (fora da função passada a ela) pode aparecer. A coluna da tabela
 * (`usoCreditosPedidos.status`, importada do esquema) não conta.
 */
import ts from 'typescript'

export interface Violacao {
  regra: 1 | 2
  linha: number
  trecho: string
}

const DEVOLVE = /^(estornar|refund|devolver)/i
const RESERVA = /^(reserv|cobrir|debitar)/i

function nomeDaChamada(c: ts.CallExpression): string | null {
  const e = c.expression
  if (ts.isIdentifier(e)) return e.text
  if (ts.isPropertyAccessExpression(e)) return e.name.text
  return null
}

function linhaDe(sf: ts.SourceFile, n: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1
}

function semAwait(e: ts.Expression): ts.Expression {
  let x = e
  while (ts.isAwaitExpression(x) || ts.isParenthesizedExpression(x) || ts.isNonNullExpression(x)) x = x.expression
  return x
}

function ehChamadaDeReserva(e: ts.Expression): boolean {
  const x = semAwait(e)
  return ts.isCallExpression(x) && RESERVA.test(nomeDaChamada(x) ?? '')
}

function funcaoQueContem(n: ts.Node): ts.FunctionLikeDeclaration | null {
  let p: ts.Node | undefined = n.parent
  while (p) {
    if (ts.isFunctionLike(p) && (p as ts.FunctionLikeDeclaration).body) return p as ts.FunctionLikeDeclaration
    p = p.parent
  }
  return null
}

function visitar(n: ts.Node, f: (n: ts.Node) => void): void {
  f(n)
  n.forEachChild((c) => visitar(c, f))
}

/** As variáveis declaradas na função com o inicializador (para saber se vieram de uma reserva). */
function declaracoes(fn: ts.FunctionLikeDeclaration): Map<string, ts.Expression | undefined> {
  const m = new Map<string, ts.Expression | undefined>()
  visitar(fn, (n) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name)) m.set(n.name.text, n.initializer)
  })
  return m
}

/** A condição lê o resultado de uma reserva? */
function condicaoDeReserva(cond: ts.Expression, decl: Map<string, ts.Expression | undefined>): boolean {
  let achou = false
  visitar(cond, (n) => {
    if (achou) return
    if (ts.isPropertyAccessExpression(n) && (n.name.text === 'cabe' || n.name.text === 'ok')) achou = true
    else if (ts.isCallExpression(n) && RESERVA.test(nomeDaChamada(n) ?? '')) achou = true
    else if (ts.isIdentifier(n)) {
      const ini = decl.get(n.text)
      if (ini && ehChamadaDeReserva(ini)) achou = true
    }
  })
  return achou
}

function terminaSaindo(s: ts.Statement): boolean {
  if (ts.isReturnStatement(s) || ts.isThrowStatement(s)) return true
  if (ts.isBlock(s)) {
    const ult = s.statements[s.statements.length - 1]
    return ult !== undefined && terminaSaindo(ult)
  }
  if (ts.isIfStatement(s)) return terminaSaindo(s.thenStatement) && !!s.elseStatement && terminaSaindo(s.elseStatement)
  return false
}

function ehFalso(e: ts.Expression): boolean {
  const x = semAwait(e)
  if (x.kind === ts.SyntaxKind.FalseKeyword || x.kind === ts.SyntaxKind.NullKeyword) return true
  if (ts.isIdentifier(x) && x.text === 'undefined') return true
  return ts.isNumericLiteral(x) && Number(x.text) === 0
}

/** A atribuição que liga a marca aconteceu depois de a reserva dar certo? */
function atribuicaoConfirmada(
  atrib: ts.BinaryExpression,
  fn: ts.FunctionLikeDeclaration,
  decl: Map<string, ts.Expression | undefined>,
): boolean {
  if (ehChamadaDeReserva(atrib.right)) return true
  const dir = semAwait(atrib.right)
  let filho: ts.Node = atrib
  let p: ts.Node | undefined = atrib.parent
  while (p && p !== fn) {
    if (ts.isIfStatement(p) && p.thenStatement === filho && condicaoDeReserva(p.expression, decl)) return true
    if (ts.isIfStatement(p) && p.thenStatement === filho && ts.isIdentifier(dir) && semAwait(p.expression) === dir)
      return decl.has(dir.text) && !!decl.get(dir.text) && ehChamadaDeReserva(decl.get(dir.text) as ts.Expression)
    if (ts.isBlock(p) || ts.isSourceFile(p)) {
      const corpo = (p as ts.Block).statements
      const i = corpo.findIndex((s) => s === filho)
      for (let j = 0; j < i; j++) {
        const s = corpo[j]
        if (ts.isIfStatement(s) && condicaoDeReserva(s.expression, decl) && terminaSaindo(s.thenStatement)) return true
      }
    }
    filho = p
    p = p.parent
  }
  return false
}

/** O objeto em que a devolução é chamada (`reserva` em `reserva?.estornar()`, `adm` em `adm.ticket.devolver()`). */
function raizDoReceptor(c: ts.CallExpression): string | null {
  let e: ts.Expression = c.expression
  if (!ts.isPropertyAccessExpression(e)) return null
  e = e.expression
  while (ts.isPropertyAccessExpression(e) || ts.isNonNullExpression(e) || ts.isParenthesizedExpression(e))
    e = e.expression
  return ts.isIdentifier(e) ? e.text : null
}

/** O identificador está sob um `!` dentro da condição? (`!entregou` diz quando NÃO devolver; não é a marca da reserva.) */
function negado(x: ts.Node, raiz: ts.Node): boolean {
  let p: ts.Node | undefined = x.parent
  while (p && p !== raiz.parent) {
    if (ts.isPrefixUnaryExpression(p) && p.operator === ts.SyntaxKind.ExclamationToken) return true
    p = p.parent
  }
  return false
}

/**
 * A marca foi ligada e só DEPOIS a reserva que ela representa foi pedida (`marca = n; ...; reservar(..., marca)`)? É o caso em
 * que uma guarda de OUTRA reserva, anterior, parece confirmar a marca: o valor dela ainda vai ser reservado, e pode não caber.
 */
function reservadaDepois(a: ts.BinaryExpression, marca: string, fn: ts.FunctionLikeDeclaration): boolean {
  let achou = false
  visitar(fn, (c) => {
    if (achou || !ts.isCallExpression(c) || c.pos < a.end || !RESERVA.test(nomeDaChamada(c) ?? '')) return
    for (const arg of c.arguments)
      visitar(arg, (x) => {
        if (ts.isIdentifier(x) && x.text === marca) achou = true
      })
  })
  return achou
}

/** A raiz de uma expressão (`achado` em `achado.status`, `rows` em `rows[0].status`). */
function raizDaExpressao(e: ts.Expression): ts.Identifier | null {
  let x: ts.Expression = e
  while (
    ts.isPropertyAccessExpression(x) ||
    ts.isElementAccessExpression(x) ||
    ts.isNonNullExpression(x) ||
    ts.isParenthesizedExpression(x)
  )
    x = x.expression
  return ts.isIdentifier(x) ? x : null
}

export function regraDaDevolucao(texto: string, arquivo = 'x.ts'): Violacao[] {
  const sf = ts.createSourceFile(arquivo, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const out: Violacao[] = []
  visitar(sf, (n) => {
    if (!ts.isTryStatement(n) || !n.finallyBlock) return
    const fn = funcaoQueContem(n)
    if (!fn) return
    const decl = declaracoes(fn)
    visitar(n.finallyBlock, (c) => {
      if (!ts.isCallExpression(c) || !DEVOLVE.test(nomeDaChamada(c) ?? '')) return
      /* No próprio objeto da reserva (`reserva?.estornar()`, `consumoReservado.estornar()`): ela só existe se foi feita. */
      const marcas = new Set<string>()
      const dono = raizDoReceptor(c)
      if (dono) marcas.add(dono)
      let p: ts.Node | undefined = c.parent
      while (p && p !== n.finallyBlock) {
        if (ts.isIfStatement(p)) {
          const cond = p.expression
          visitar(cond, (x) => {
            if (ts.isIdentifier(x) && decl.has(x.text) && !negado(x, cond)) marcas.add(x.text)
          })
        }
        p = p.parent
      }
      if (marcas.size === 0) {
        out.push({ regra: 1, linha: linhaDe(sf, c), trecho: `devolução sem marca de reserva: ${c.getText(sf)}` })
        return
      }
      for (const marca of marcas) {
        if (!decl.has(marca)) continue
        visitar(fn, (a) => {
          if (
            ts.isBinaryExpression(a) &&
            a.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
            ts.isIdentifier(a.left) &&
            a.left.text === marca &&
            !ehFalso(a.right) &&
            (!atribuicaoConfirmada(a, fn, decl) || reservadaDepois(a, marca, fn))
          )
            out.push({
              regra: 1,
              linha: linhaDe(sf, a),
              trecho: `marca ligada antes da reserva confirmada: ${a.getText(sf)}`,
            })
        })
      }
    })
  })
  return out
}

export function regraDoStatusNaTransacao(texto: string, arquivo = 'x.ts'): Violacao[] {
  const sf = ts.createSourceFile(arquivo, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  /* As tabelas do esquema: `tabela.status` é a coluna, não um valor lido. */
  const tabelas = new Set<string>()
  for (const s of sf.statements) {
    if (!ts.isImportDeclaration(s) || !/schema$/.test(s.moduleSpecifier.getText(sf).replace(/["']/g, ''))) continue
    const nomes = s.importClause?.namedBindings
    if (nomes && ts.isNamedImports(nomes)) for (const e of nomes.elements) tabelas.add(e.name.text)
  }
  const out: Violacao[] = []
  visitar(sf, (n) => {
    if (!ts.isCallExpression(n) || nomeDaChamada(n) !== 'emTransacao') return
    const fn = funcaoQueContem(n)
    if (!fn?.body) return
    const dentro = n.arguments[0]
    const ehDentro = (x: ts.Node) => !!dentro && x.pos >= dentro.pos && x.end <= dentro.end
    /* Os valores declarados DENTRO da transação (relidos sob a trava). Um `status` de qualquer outro valor (lido antes dela,
       mesmo que usado dentro) é decisão por leitura velha. */
    const declaradosDentro = new Set<string>()
    if (dentro)
      visitar(dentro, (d) => {
        if ((ts.isVariableDeclaration(d) || ts.isParameter(d)) && ts.isIdentifier(d.name))
          declaradosDentro.add(d.name.text)
      })
    visitar(fn.body, (x) => {
      if (!ts.isPropertyAccessExpression(x) || x.name.text !== 'status') return
      const raiz = raizDaExpressao(x.expression)
      if (raiz && tabelas.has(raiz.text)) return
      if (ehDentro(x) && raiz && declaradosDentro.has(raiz.text)) return
      out.push({ regra: 2, linha: linhaDe(sf, x), trecho: `status lido fora da transação: ${x.getText(sf)}` })
    })
  })
  return out
}
