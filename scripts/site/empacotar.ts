/**
 * O SCRIPT DA HOME (`src/site/inicio.js`) EM UM ARQUIVO: o motor de partículas do app mais o pedaço do three que ele usa,
 * fora do bundle do app. O nome leva o resumo do conteúdo, para o cache não servir a versão velha depois de um deploy.
 */
import { createHash } from 'node:crypto';
import path from 'node:path';

import { build } from 'esbuild';

export async function empacotarHome(raiz: string): Promise<{ caminho: string; codigo: string }> {
  const r = await build({
    entryPoints: [path.join(raiz, 'src', 'site', 'inicio.js')],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2022',
    minify: true,
    legalComments: 'none',
    logLevel: 'error',
  });
  const codigo = r.outputFiles[0].text;
  const resumo = createHash('sha256').update(codigo).digest('hex').slice(0, 10);
  return { caminho: `/site/inicio-${resumo}.js`, codigo };
}
