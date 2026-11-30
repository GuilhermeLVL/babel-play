/**
 * As tabelas que as MIGRAÇÕES do Postgres deixam com uma coluna `user_id`, lidas do SQL (não do schema Drizzle): uma tabela criada só
 * por migração, sem par no `schema.ts`, escaparia de uma conferência que olha só o schema. Leitor de propósito simples, para o SQL que o
 * drizzle-kit e as migrações à mão do projeto escrevem: `CREATE TABLE`, `ALTER TABLE ... ADD COLUMN`, `ALTER TABLE ... RENAME TO`,
 * `ALTER TABLE ... DROP COLUMN` e `DROP TABLE`, aplicados EM ORDEM.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const NOME = String.raw`(?:"?[a-z_][a-z0-9_]*"?\.)?"?([a-z_][a-z0-9_]*)"?`

/** Tira comentários de linha (`-- ...`) para um "user_id" citado em comentário não contar. */
function semComentarios(sqlDaMigracao: string): string {
  return sqlDaMigracao.replace(/--[^\n]*/g, '')
}

/** Os nomes das colunas declaradas no corpo de um CREATE TABLE (a primeira palavra de cada item que não é restrição). */
function colunasDoCorpo(corpo: string): string[] {
  const itens: string[] = []
  let nivel = 0
  let atual = ''
  for (const ch of corpo) {
    if (ch === '(') nivel++
    if (ch === ')') nivel--
    if (ch === ',' && nivel === 0) {
      itens.push(atual)
      atual = ''
    } else atual += ch
  }
  itens.push(atual)
  return itens
    .map((i) => i.trim())
    .filter((i) => i && !/^(constraint|primary|unique|foreign|check|exclude)\b/i.test(i))
    .map((i) => (/^"?([a-z_][a-z0-9_]*)"?/i.exec(i)?.[1] ?? '').toLowerCase())
    .filter(Boolean)
}

/** Aplica, em ordem, as instruções de cada SQL e devolve as tabelas que terminam com coluna `user_id` (nome no banco, ordenado). */
export function tabelasComUserIdNasMigracoes(sqls: readonly string[]): string[] {
  const colunas = new Map<string, Set<string>>()
  for (const bruto of sqls) {
    for (const instrucao of semComentarios(bruto).split(/;|--> statement-breakpoint/)) {
      const t = instrucao.trim()
      let m: RegExpExecArray | null
      if (
        (m = new RegExp(
          String.raw`^create\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?${NOME}\s*\(([\s\S]*)\)`,
          'i',
        ).exec(t))
      ) {
        colunas.set(m[1].toLowerCase(), new Set(colunasDoCorpo(m[2])))
      } else if ((m = new RegExp(String.raw`^drop\s+table\s+(?:if\s+exists\s+)?${NOME}`, 'i').exec(t))) {
        colunas.delete(m[1].toLowerCase())
      } else if (
        (m = new RegExp(String.raw`^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${NOME}\s+([\s\S]*)$`, 'i').exec(t))
      ) {
        const tabela = m[1].toLowerCase()
        const resto = m[2]
        const renomeada = /^rename\s+to\s+"?([a-z_][a-z0-9_]*)"?/i.exec(resto)
        if (renomeada) {
          const cols = colunas.get(tabela)
          colunas.delete(tabela)
          if (cols) colunas.set(renomeada[1].toLowerCase(), cols)
          continue
        }
        const cols = colunas.get(tabela) ?? new Set<string>()
        for (const a of resto.matchAll(/add\s+column\s+(?:if\s+not\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?/gi))
          cols.add(a[1].toLowerCase())
        for (const d of resto.matchAll(/drop\s+column\s+(?:if\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?/gi))
          cols.delete(d[1].toLowerCase())
        const col = /^rename\s+column\s+"?([a-z_][a-z0-9_]*)"?\s+to\s+"?([a-z_][a-z0-9_]*)"?/i.exec(resto)
        if (col) {
          cols.delete(col[1].toLowerCase())
          cols.add(col[2].toLowerCase())
        }
        if (cols.size) colunas.set(tabela, cols)
      }
    }
  }
  return [...colunas.entries()]
    .filter(([, c]) => c.has('user_id'))
    .map(([t]) => t)
    .sort()
}

/** O SQL de cada migração do Postgres, na ordem do nome do arquivo (a ordem em que rodam). */
export function sqlDasMigracoesPg(raiz = process.cwd()): string[] {
  const pasta = path.join(raiz, 'server/db/migrations-pg')
  return readdirSync(pasta)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => readFileSync(path.join(pasta, f), 'utf8'))
}
