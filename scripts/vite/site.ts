import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import type { Plugin } from 'vite';

import { empacotarHome } from '../site/empacotar';
import { gerarSite, opcoesDoAmbiente, PAGINAS_LEGAIS, paginaLegal } from '../site/gerar';
import { caminhoDaFonte, caminhoDaFonteDoTexto } from '../site/layout';

/** As fontes do site público: Archivo (a marca) e Geist (o resto), variáveis e latin, já dependências do app. */
const PACOTE_DA_FONTE = '@fontsource-variable/archivo';
const ARQUIVO_DA_FONTE = 'files/archivo-latin-wdth-normal.woff2';
const PACOTE_DA_FONTE_DO_TEXTO = '@fontsource-variable/geist';
const ARQUIVO_DA_FONTE_DO_TEXTO = 'files/geist-latin-wght-normal.woff2';

/** As letras dos temas que a home mostra (seção "Do seu jeito"): só descem quando o desenho precisa. */
const FONTES_DOS_TEMAS: [string, string][] = [
  ['/fontes/newsreader.woff2', '@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2'],
  ['/fontes/geist-mono.woff2', '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2'],
  ['/fontes/silkscreen.woff2', '@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff2'],
];

const versaoDoPacote = (pasta: string): string =>
  (JSON.parse(readFileSync(path.join(pasta, 'package.json'), 'utf8')) as { version: string }).version;

/**
 * O SITE PÚBLICO NO BUILD (`scripts/site/gerar.ts`): grava as páginas estáticas, o sitemap, o robots, o
 * manifesto e (com `ADSENSE_PUB_ID`) o `ads.txt` em `dist/`, veste as páginas legais com o layout e copia as
 * fontes com a versão no nome. Antes
 * do `precomprimir` na lista de plugins. A edição estática (`VITE_EDICAO_ESTATICA=1`, Pages) é só o app:
 * não gera nada.
 */
export function siteDoBuild(envDoVite: Record<string, string>): Plugin {
  let saida = 'dist';
  let raiz = process.cwd();
  return {
    name: 'site-publico',
    apply: 'build',
    configResolved(c) {
      raiz = c.root;
      saida = path.resolve(c.root, c.build.outDir);
    },
    async closeBundle() {
      const env = { ...process.env, ...envDoVite };
      if (env.VITE_EDICAO_ESTATICA === '1') return;
      const pastaDaFonte = path.join(raiz, 'node_modules', PACOTE_DA_FONTE);
      const pastaDaFonteDoTexto = path.join(raiz, 'node_modules', PACOTE_DA_FONTE_DO_TEXTO);
      const versao = versaoDoPacote(pastaDaFonte);
      const versaoDoTexto = versaoDoPacote(pastaDaFonteDoTexto);
      if (!env.SITE_FLAGS_DE_VENDA?.trim()) {
        /* `::warning::` vira anotação no GitHub Actions; fora dele, só a linha. */
        console.warn(
          `${process.env.GITHUB_ACTIONS ? '::warning::' : ''}[site-publico] SITE_FLAGS_DE_VENDA vazia: /planos sai com a venda fechada ` +
            '(Grátis + Premium). Se a produção vende outros planos, defina a var do Environment com as flags ligadas no banco.',
        );
      }
      const { opcoes, ignorados } = opcoesDoAmbiente(env, path.join(raiz, 'content', 'guias'), versao, versaoDoTexto);
      const home = await empacotarHome(raiz);
      const arquivos = gerarSite({ ...opcoes, scriptDaHome: home.caminho });
      arquivos.set(home.caminho.slice(1), home.codigo);
      for (const [relativo, conteudo] of arquivos) {
        const destino = path.join(saida, relativo);
        mkdirSync(path.dirname(destino), { recursive: true });
        writeFileSync(destino, conteudo);
      }
      /* As páginas legais (copiadas de `public/` pelo Vite) ganham o layout do site; o texto não muda. */
      for (const [arquivo, caminho] of PAGINAS_LEGAIS) {
        const destino = path.join(saida, arquivo);
        if (!existsSync(destino)) continue;
        writeFileSync(
          destino,
          paginaLegal(readFileSync(destino, 'utf8'), {
            caminho,
            urlDoSite: opcoes.urlDoSite,
            versaoDaFonte: versao,
            versaoDaFonteDoTexto: versaoDoTexto,
          }),
        );
      }
      for (const [destinoPublico, origem] of [
        [caminhoDaFonte(versao), path.join(pastaDaFonte, ARQUIVO_DA_FONTE)],
        [caminhoDaFonteDoTexto(versaoDoTexto), path.join(pastaDaFonteDoTexto, ARQUIVO_DA_FONTE_DO_TEXTO)],
        ...FONTES_DOS_TEMAS.map(([publico, origem]) => [publico, path.join(raiz, 'node_modules', origem)]),
      ]) {
        const fonte = path.join(saida, destinoPublico);
        mkdirSync(path.dirname(fonte), { recursive: true });
        copyFileSync(origem, fonte);
      }
      console.log(
        `[site-publico] ${opcoes.guias.length} guia(s) publicado(s), ${ignorados.length} fora (rascunho ou sem frontmatter); ` +
          `URL ${opcoes.urlDoSite}; ads.txt ${opcoes.adsensePubId ? 'sim' : 'não'}`,
      );
    },
  };
}
