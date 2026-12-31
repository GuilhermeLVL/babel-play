/**
 * A CASCA E O INÍCIO DESCEM JUNTO COM A ENTRADA (etapa 1 do plano de 28/12/2026).
 *
 * O menu e o Início são pedaços à parte, e o navegador só os pedia depois de baixar e rodar a entrada: uma segunda rodada inteira de
 * rede antes de a primeira tela aparecer. Medido num celular simples (CPU 6×, 1,6 Mb/s, 150 ms, HTTP/2): essa rodada ia de 1,9 s a
 * 3,1 s. Aqui cada arquivo dela vira `<link rel="modulepreload">` (o CSS, `preload`) no `index.html`, e desce em paralelo.
 *
 * Só o que TODA tela usa (o menu) e a tela em que quase toda visita começa. O resto continua sob demanda: juntar mais coisa aqui
 * atrasa a entrada (`tests/casca-no-html.test.ts` tem o teto).
 */
import type { Plugin } from 'vite';

import { arquivosDoModulo, linksQueFaltam } from './preCarregarEfemero';

export const DA_CASCA = [
  'src/components/shell/TrilhoDoQuest.tsx',
  'src/components/shell/CabecalhoSimples.tsx',
  'src/components/views/sinal/InicioSinal.tsx',
];

interface PedacoComCss {
  type: 'chunk' | 'asset';
  fileName: string;
  facadeModuleId?: string | null;
  imports?: string[];
  viteMetadata?: { importedCss?: Set<string> };
}

/** Os arquivos da casca (JS e CSS), sem repetir. Pura, para o teste. */
export function arquivosDaCasca(bundle: Record<string, PedacoComCss>): string[] {
  const js = new Set(DA_CASCA.flatMap((m) => arquivosDoModulo(bundle, m)));
  const css = new Set([...js].flatMap((f) => [...(bundle[f]?.viteMetadata?.importedCss ?? [])]));
  return [...css, ...js];
}

export function preCarregarCasca(): Plugin {
  let base = '/';
  return {
    name: 'pre-carregar-casca',
    apply: 'build',
    configResolved(c) {
      base = c.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        return linksQueFaltam(html, arquivosDaCasca(ctx.bundle as unknown as Record<string, PedacoComCss>), base).map(
          (href) => ({
            tag: 'link',
            attrs: href.endsWith('.css')
              ? { rel: 'preload', as: 'style', crossorigin: true, href }
              : { rel: 'modulepreload', crossorigin: true, href },
            injectTo: 'head' as const,
          }),
        );
      },
    },
  };
}
