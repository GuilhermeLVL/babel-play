/**
 * PRELOAD DA FONTE QUE PINTA O PRIMEIRO TEXTO.
 *
 * As fontes agora são arquivos do próprio site (`/assets/geist-latin-wght-normal-<hash>.woff2`). O
 * navegador só descobre uma fonte depois de ler o CSS e achar texto que a usa; um
 * `<link rel="preload" as="font">` no `index.html` faz o download começar junto com o do CSS e do JS.
 * Só a Geist, no subset latin: é a letra do visual de fábrica (título e corpo), variável, um arquivo cobre todos os pesos. Era a Inter
 * até 28/12/2026: ela descia antes de tudo e a primeira tela nem a usava. Quem escolheu outro tema baixa a letra dele pelo CSS. A Archivo (títulos) saiu
 * do preload em 17/11/2026 (carga-rapida-no-celular): no 4G lento, os 34 KB dela disputavam a banda com o CSS e
 * com a Inter, que é a fonte do texto do LCP (o cartão "Legendar agora"); os títulos trocam de fonte um instante
 * depois (`font-display: swap`). O nome com hash só existe depois do build, por isso é um plugin.
 * `crossorigin` é obrigatório em preload de fonte (mesmo na mesma origem), senão o navegador baixa duas vezes.
 */
import type { Plugin } from 'vite';

interface ItemDoBundle {
  type: 'chunk' | 'asset';
  fileName: string;
}

const CRITICAS = [/^assets\/geist-latin-wght-normal-[\w-]+\.woff2$/];

/** Os arquivos de fonte críticos presentes no bundle, na ordem de CRITICAS. Pura, para o teste. */
export function fontesCriticas(bundle: Record<string, ItemDoBundle>): string[] {
  const nomes = Object.values(bundle)
    .filter((i) => i.type === 'asset')
    .map((i) => i.fileName);
  return CRITICAS.flatMap((re) => nomes.filter((n) => re.test(n)));
}

export function preCarregarFontes(): Plugin {
  let base = '/';
  return {
    name: 'pre-carregar-fontes-criticas',
    apply: 'build',
    configResolved(c) {
      base = c.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        return fontesCriticas(ctx.bundle as Record<string, ItemDoBundle>).map((f) => ({
          tag: 'link',
          attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href: `${base}${f}` },
          injectTo: 'head' as const,
        }));
      },
    },
  };
}
