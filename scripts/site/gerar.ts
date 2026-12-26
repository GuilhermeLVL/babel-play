/**
 * O SITE PÚBLICO NO BUILD (Tarefa 1 de `docs/specs/2026-10-25-site-publico-seo-e-anuncios.md`).
 *
 * Gera, como arquivos estáticos ao lado do app em `dist/`:
 *
 *   inicio.html          a home (`/`; o Worker a serve na raiz, porque `index.html` é o app)
 *   planos.html          `/planos`, preços de `src/core/planos.ts`
 *   sobre|contato|ajuda.html, guias.html, guias/<slug>.html
 *   404.html             o `not_found_handling: "404-page"` do `wrangler.jsonc` a devolve com status 404
 *   sitemap.xml, robots.txt, ads.txt (só com `ADSENSE_PUB_ID`)
 *   .well-known/security.txt  o canal para avisar de falha de segurança (RFC 9116; SEC-F0-5)
 *
 * `.html` na raiz, e não `<rota>/index.html`: o Static Assets serve `planos.html` em `/planos` (sem barra
 * final), que é o endereço canônico. O app continua em `dist/index.html` e o Worker o serve em `/app`.
 *
 * Função pura sobre as opções (os guias vêm lidos): os testes chamam `gerarSite` direto.
 */
import { readFileSync } from 'node:fs';

import { type LatenciaPublicada } from '../../src/core/latencia/agregarLatencia';
import { validarLatencia } from '../../src/core/latencia/contratoDaLatencia';
import { CAMINHO_DO_DESEMPENHO, corpoDoDesempenho, deveGerarDesempenho } from './desempenho';
import { type Guia, lerGuias } from './guias';
import { corpoDaHome, CSS_DA_HOME } from './home';
import { pagina } from './layout';
import {
  corpoDaAjuda,
  corpoDoContato,
  corpoDo404,
  corpoDoGuia,
  corpoDosGuias,
  corpoDoSobre,
  corpoDosPlanos,
  EMAIL_DE_CONTATO,
} from './paginas';
import { lerFlagsDoSite, planosDoSite, webApplicationJsonLd } from './planosDoSite';

/** O endereço do site quando o build não diz outro (canonical, sitemap, robots). */
export const URL_PADRAO_DO_SITE = 'https://frasy.com.br';

/**
 * A URL do site: `VITE_PUBLIC_URL` se for `https://` válida (sem barra final), senão a de produção. O
 * staging, que tem a própria `VITE_PUBLIC_URL`, sai com canonical do staging — e é `noindex` pelo Worker.
 */
export function urlDoSite(env: Record<string, string | undefined>): string {
  const bruta = (env.VITE_PUBLIC_URL ?? '').trim().replace(/\/+$/, '');
  try {
    if (bruta && new URL(bruta).protocol === 'https:') return bruta;
  } catch {
    /* inválida: a padrão */
  }
  return URL_PADRAO_DO_SITE;
}

/** O id do AdSense no formato do `ads.txt` (`pub-` + dígitos), ou `null`. Aceita `ca-pub-…`. */
export function idDoAdsense(valor: string | undefined): string | null {
  const v = (valor ?? '').trim().replace(/^ca-/, '');
  return /^pub-\d{10,20}$/.test(v) ? v : null;
}

export interface OpcoesDoSite {
  urlDoSite: string;
  guias: Guia[];
  /** Flags de venda ligadas (`SITE_FLAGS_DE_VENDA`). */
  flags: Set<string>;
  /** O anual à venda (`SITE_ANUAL_A_VENDA=1`, o par do `ANUAL_ENABLED` do Worker); ausente = fechado. */
  anualAVenda?: boolean;
  adsensePubId: string | null;
  versaoDaFonte: string;
  /** Versão do pacote da Geist (padrão: a da Archivo). */
  versaoDaFonteDoTexto?: string;
  /** O `latencia.json` lido e VALIDADO (`SITE_LATENCIA_ARQUIVO`); só vira a página `/desempenho` com a flag `latencia_publicada` na lista. */
  latencia?: LatenciaPublicada | null;
  /** O script da home, com o resumo do conteúdo no nome (`empacotar.ts`). */
  scriptDaHome?: string;
  /** O dia do build (injetável nos testes); decide se o arquivo ainda vale (35 dias). */
  hoje?: Date;
}

/** As páginas indexáveis, na ordem do sitemap: [caminho, arquivo]. */
const FIXAS: [string, string][] = [
  ['/', 'inicio.html'],
  ['/planos', 'planos.html'],
  ['/guias', 'guias.html'],
  ['/ajuda', 'ajuda.html'],
  ['/sobre', 'sobre.html'],
  ['/contato', 'contato.html'],
];

/** As páginas escritas à mão em `public/` que também entram no sitemap. */
const DE_PUBLIC = ['/privacidade', '/termos'];

function sitemap(url: string, guias: Guia[], comDesempenho = false): string {
  const entradas = [
    ...FIXAS.map(([c]) => ({ loc: `${url}${c}`, lastmod: undefined as string | undefined })),
    ...(comDesempenho ? [{ loc: `${url}${CAMINHO_DO_DESEMPENHO}`, lastmod: undefined as string | undefined }] : []),
    ...DE_PUBLIC.map((c) => ({ loc: `${url}${c}`, lastmod: undefined as string | undefined })),
    ...guias.map((g) => ({ loc: `${url}/guias/${g.slug}`, lastmod: g.publicado })),
  ];
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entradas
      .map((e) => `  <url><loc>${e.loc}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}</url>`)
      .join('\n') +
    '\n</urlset>\n'
  );
}

/** O `robots.txt` da produção (fora dela, o Worker responde `Disallow: /`). */
export function robots(url: string): string {
  return `User-agent: *\nDisallow: /api/\nDisallow: /app\nDisallow: /auth/\n\nSitemap: ${url}/sitemap.xml\n`;
}

/** Quanto o `security.txt` vale a partir do build: a RFC 9116 pede `Expires` a MENOS de um ano. */
const VALIDADE_DO_SECURITY_TXT_MS = 364 * 24 * 3_600_000;

/**
 * O `/.well-known/security.txt` (RFC 9116; SEC-F0-5 da auditoria F0): onde avisar de uma falha de segurança.
 * O contato é o e-mail que o site e a política de privacidade já publicam (`EMAIL_DE_CONTATO`), não um novo.
 * `Expires` conta do dia do build: cada deploy o renova.
 */
export function securityTxt(url: string, hoje: Date = new Date()): string {
  const expira = new Date(hoje.getTime() + VALIDADE_DO_SECURITY_TXT_MS);
  return (
    `Contact: mailto:${EMAIL_DE_CONTATO}\n` +
    `Expires: ${expira.toISOString()}\n` +
    'Preferred-Languages: pt, en\n' +
    `Canonical: ${url}/.well-known/security.txt\n`
  );
}

/** Todos os arquivos do site: caminho relativo a `dist/` → conteúdo. */
export function gerarSite(o: OpcoesDoSite): Map<string, string> {
  const url = o.urlDoSite;
  const base = { urlDoSite: url, versaoDaFonte: o.versaoDaFonte, versaoDaFonteDoTexto: o.versaoDaFonteDoTexto };
  const planos = planosDoSite(o.flags, o.anualAVenda === true);
  const arquivos = new Map<string, string>();
  const organizacao = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Frasy',
    url: `${url}/`,
    logo: `${url}/icones/icone-512.png`,
    email: EMAIL_DE_CONTATO,
  };

  arquivos.set(
    'inicio.html',
    pagina({
      ...base,
      caminho: '/',
      titulo: 'Frasy: aprenda idiomas com o que você já assiste e escuta',
      descricao:
        'Legenda e tradução ao vivo de vídeos, aulas, jogos e conversas, no computador ou no celular. Toque numa palavra e ela volta para você revisar.',
      corpo: corpoDaHome(o.guias),
      inteira: true,
      estilo: CSS_DA_HOME,
      scripts: [o.scriptDaHome ?? '/site/inicio.js'],
      jsonLd: [
        organizacao,
        { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Frasy', url: `${url}/`, inLanguage: 'pt-BR' },
      ],
    }),
  );
  arquivos.set(
    'planos.html',
    pagina({
      ...base,
      caminho: '/planos',
      atual: '/planos',
      titulo: 'Planos e preços | Frasy',
      descricao:
        'O que roda no seu aparelho é grátis. Veja o que os planos pagos acrescentam, quanto custam e como funciona o teste sem cartão.',
      corpo: corpoDosPlanos(planos),
      jsonLd: [webApplicationJsonLd(planos, url)],
    }),
  );
  arquivos.set(
    'sobre.html',
    pagina({
      ...base,
      caminho: '/sobre',
      atual: '/sobre',
      titulo: 'Sobre o Frasy',
      descricao:
        'Por que o Frasy existe, no que acreditamos (seu aparelho primeiro, nuvem só com o seu consentimento, estudo sem pressão) e quem faz.',
      corpo: corpoDoSobre(),
      jsonLd: [organizacao],
    }),
  );
  arquivos.set(
    'contato.html',
    pagina({
      ...base,
      caminho: '/contato',
      titulo: 'Contato | Frasy',
      descricao: `Fale com o Frasy pelo e-mail ${EMAIL_DE_CONTATO}: suporte, pagamento, privacidade e pedidos sobre seus dados.`,
      corpo: corpoDoContato(),
    }),
  );
  arquivos.set(
    'ajuda.html',
    pagina({
      ...base,
      caminho: '/ajuda',
      atual: '/ajuda',
      titulo: 'Ajuda | Frasy',
      descricao:
        'Perguntas frequentes sobre o Frasy: navegadores, como colocar legenda num vídeo, o que roda no aparelho, revisão, Anki, planos e privacidade.',
      corpo: corpoDaAjuda(),
    }),
  );
  arquivos.set(
    'guias.html',
    pagina({
      ...base,
      caminho: '/guias',
      atual: '/guias',
      titulo: 'Guias para aprender idiomas | Frasy',
      descricao:
        'Guias práticos para aprender idiomas com séries, podcasts, músicas e conversas, e para fazer a revisão espaçada trabalhar a seu favor.',
      corpo: corpoDosGuias(o.guias),
    }),
  );
  for (const g of o.guias) {
    arquivos.set(
      `guias/${g.slug}.html`,
      pagina({
        ...base,
        caminho: `/guias/${g.slug}`,
        atual: '/guias',
        tipoOg: 'article',
        titulo: `${g.titulo} | Frasy`,
        descricao: g.descricao,
        corpo: corpoDoGuia(g, o.guias),
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: g.titulo,
            description: g.descricao,
            datePublished: g.publicado,
            inLanguage: 'pt-BR',
            keywords: g.palavrasChave.join(', '),
            mainEntityOfPage: `${url}/guias/${g.slug}`,
            author: { '@type': 'Organization', name: 'Frasy', url: `${url}/` },
            publisher: { '@type': 'Organization', name: 'Frasy', logo: `${url}/icones/icone-512.png` },
          },
        ],
      }),
    );
  }
  arquivos.set(
    '404.html',
    pagina({
      ...base,
      caminho: null,
      naoIndexar: true,
      titulo: 'Página não encontrada | Frasy',
      descricao: 'Este endereço não existe no Frasy.',
      corpo: corpoDo404(),
    }),
  );
  const desempenho = deveGerarDesempenho(o.flags, o.latencia, o.hoje);
  if (desempenho && o.latencia) {
    arquivos.set(
      'desempenho.html',
      pagina({
        ...base,
        caminho: CAMINHO_DO_DESEMPENHO,
        titulo: 'Desempenho medido | Frasy',
        descricao:
          'Quanto tempo a legenda traduzida leva para aparecer, por tipo de aparelho, com a definição da medida e o que ela não garante.',
        corpo: corpoDoDesempenho(o.latencia),
      }),
    );
  }
  arquivos.set('sitemap.xml', sitemap(url, o.guias, desempenho));
  arquivos.set('robots.txt', robots(url));
  arquivos.set('.well-known/security.txt', securityTxt(url, o.hoje));
  if (o.adsensePubId) arquivos.set('ads.txt', `google.com, ${o.adsensePubId}, DIRECT, f08c47fec0942fa0\n`);
  return arquivos;
}

/** As páginas escritas à mão em `public/` que o build veste com o layout do site: arquivo → caminho. */
export const PAGINAS_LEGAIS: [string, string][] = [
  ['privacidade.html', '/privacidade'],
  ['termos.html', '/termos'],
];

const desescapar = (t: string): string =>
  t
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/**
 * UMA PÁGINA LEGAL COM O LAYOUT DO SITE: tira o título, a descrição e o miolo de `<main>` do HTML escrito à
 * mão (`public/privacidade.html`, `public/termos.html`) e devolve a página com o mesmo `<head>`, cabeçalho,
 * rodapé e CSS das outras. O texto do miolo passa intacto (é o que o jurídico revisa). Sem `<main>`, erro:
 * melhor o build cair que publicar a política vazia.
 */
export function paginaLegal(
  html: string,
  o: { caminho: string; urlDoSite: string; versaoDaFonte: string; versaoDaFonteDoTexto?: string },
): string {
  const miolo = /<main[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1];
  if (miolo === undefined) throw new Error(`página legal sem <main>: ${o.caminho}`);
  const titulo = desescapar(/<title>([^<]*)<\/title>/.exec(html)?.[1]?.trim() ?? 'Frasy');
  const descricao = desescapar(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '');
  return pagina({
    ...o,
    atual: o.caminho,
    titulo,
    descricao,
    corpo: `<article class="prosa legal">${miolo}</article>`,
  });
}

/** O `latencia.json` do build: inválido, ausente ou ilegível = `null` (a página não sai; nunca derruba o build). */
export function lerLatenciaDoBuild(caminho: string | undefined): LatenciaPublicada | null {
  if (!caminho?.trim()) return null;
  try {
    return validarLatencia(JSON.parse(readFileSync(caminho.trim(), 'utf8')));
  } catch {
    return null;
  }
}

/** As opções a partir do ambiente do build e da pasta dos guias. */
export function opcoesDoAmbiente(
  env: Record<string, string | undefined>,
  pastaDosGuias: string,
  versaoDaFonte: string,
  versaoDaFonteDoTexto: string = versaoDaFonte,
): { opcoes: OpcoesDoSite; ignorados: { arquivo: string; motivo: string }[] } {
  const { publicados, ignorados } = lerGuias(pastaDosGuias);
  return {
    opcoes: {
      urlDoSite: urlDoSite(env),
      guias: publicados,
      flags: lerFlagsDoSite(env.SITE_FLAGS_DE_VENDA),
      anualAVenda: env.SITE_ANUAL_A_VENDA?.trim() === '1',
      adsensePubId: idDoAdsense(env.ADSENSE_PUB_ID),
      latencia: lerLatenciaDoBuild(env.SITE_LATENCIA_ARQUIVO),
      versaoDaFonte,
      versaoDaFonteDoTexto,
    },
    ignorados,
  };
}
