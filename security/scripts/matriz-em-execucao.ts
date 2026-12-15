/**
 * A MATRIZ ROTA × GUARDA LIDA DO EXPRESS EM EXECUÇÃO (auditoria F0) — a conferência do inventário estático.
 *
 * Monta `criarApp()` em modo público (sem escutar porta, sem banco de verdade) e imprime a matriz de
 * `tests/seguranca/_matriz.ts` (a mesma que o teste `matriz-de-rotas` cobra). Uso:
 *
 *   AUTH_REQUIRED=1 npx tsx security/scripts/matriz-em-execucao.ts > security/evidence/F0/matriz/matriz-em-execucao.md
 *
 * `security/scripts/inventario-de-rotas.mjs` lê esta saída (se existir) e compara as duas listas de rotas.
 */
import { lerMatriz, matrizEmMarkdown } from '../../tests/seguranca/_matriz';

process.env.AUTH_REQUIRED ??= '1';
process.env.DATABASE_URL ??= 'pglite://memory';

const { criarApp } = await import('../../server/http/app');
const m = lerMatriz(criarApp({}));
process.stdout.write(`${matrizEmMarkdown(m)}\n`);
