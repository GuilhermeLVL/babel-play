/**
 * QUE JANELA FLUTUANTE ESTE NAVEGADOR DÁ, e como abrir a Document Picture-in-Picture no gesto.
 *
 * Três caminhos, do melhor para o último recurso:
 *  - `documento`: Document PiP (Chrome, Edge). Uma janela de verdade, sempre no topo, com botões;
 *  - `video`: PiP de vídeo (Safari no Mac). As legendas desenhadas num canvas viram um vídeo que fica
 *    por cima de tudo; só leitura, com pausar (e, onde o navegador mostra, "próxima" = salvar a frase);
 *  - `painel`: nenhum dos dois (Firefox, celulares). O painel que flutua dentro da página.
 *
 * ABRIR NO GESTO: `requestWindow` exige ativação do usuário. Antes, o clique mudava um estado, o React
 * renderizava e um efeito pedia a janela depois; agora o pedido é a PRIMEIRA coisa do clique.
 */
import { type Formato, normalizarTamanhos, type Tamanho } from '../../core/legendas/janelaFlutuante';
import { classesQueAtravessam } from '../appearanceSync';

export type CaminhoDaJanela = 'documento' | 'video' | 'painel';

interface EscopoDaJanela {
  documentPictureInPicture?: {
    requestWindow: (o: { width: number; height: number; preferInitialWindowPlacement?: boolean }) => Promise<Window>;
  };
  document?: { pictureInPictureEnabled?: boolean };
  HTMLCanvasElement?: { prototype: { captureStream?: unknown } };
  HTMLVideoElement?: { prototype: { requestPictureInPicture?: unknown } };
}

/** O PiP de vídeo com um canvas como fonte: precisa das duas APIs e do PiP ligado no navegador. */
export function suportaPiPDeVideo(escopo: unknown = globalThis): boolean {
  const g = (escopo ?? {}) as EscopoDaJanela;
  return (
    g.document?.pictureInPictureEnabled === true &&
    typeof g.HTMLCanvasElement?.prototype.captureStream === 'function' &&
    typeof g.HTMLVideoElement?.prototype.requestPictureInPicture === 'function'
  );
}

/**
 * `celular`: no telefone fica o painel. O iOS e o Android têm PiP de vídeo, mas a legenda num vídeo
 * por cima de outro app no celular não foi verificada (gesto, metadados, tela pequena): até ser, o
 * painel dentro da página é o caminho honesto.
 */
export function caminhoDaJanela(escopo: unknown = globalThis, { celular = false } = {}): CaminhoDaJanela {
  if (celular) return 'painel';
  const g = (escopo ?? {}) as EscopoDaJanela;
  if (g.documentPictureInPicture) return 'documento';
  if (suportaPiPDeVideo(escopo)) return 'video';
  return 'painel';
}

/**
 * Pede a janela JÁ (chame direto no clique ou na tecla, antes de qualquer `setState`) e a prepara com
 * as folhas de estilo, o tema e a margem zero. Rejeita se o navegador recusar (sem gesto, outra PiP).
 */
export function abrirJanelaDocumento(tamanho: Tamanho): Promise<Window> {
  const api = (window as unknown as EscopoDaJanela).documentPictureInPicture;
  if (!api) return Promise.reject(new Error('Document Picture-in-Picture indisponível'));
  /* `preferInitialWindowPlacement`: o Chrome reabriria no tamanho e no lugar da última PiP da origem (já abriu cobrindo a aba
     do app); o tamanho de cada formato quem guarda é o app (`lerTamanhos`). Navegador que não conhece a opção a ignora. */
  return api.requestWindow({
    width: Math.round(tamanho.largura),
    height: Math.round(tamanho.altura),
    preferInitialWindowPlacement: true,
  });
}

/**
 * Os `url(...)` relativos de uma folha, absolutos pela URL DA FOLHA. Copiada como `<style>`, a regra resolveria `./fonte.woff2`
 * pela página; na folha original ele é relativo ao CSS. `data:`, `blob:`, `#id` e endereços completos ficam como estão.
 */
export function absolutizarUrls(css: string, base: string): string {
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (todo, _aspas: string, endereco: string) => {
    if (/^(data:|blob:|#|[a-z][a-z0-9+.-]*:)/i.test(endereco)) return todo;
    try {
      return `url("${new URL(endereco, base).href}")`;
    } catch {
      return todo;
    }
  });
}

/** É uma folha de estilo da página (`<style>` ou `<link rel="stylesheet">`)? */
function ehFolha(no: Node): no is HTMLStyleElement | HTMLLinkElement {
  if (no.nodeType !== 1) return false;
  const el = no as Element;
  if (el.tagName === 'STYLE') return true;
  return el.tagName === 'LINK' && /(^|\s)stylesheet(\s|$)/i.test(el.getAttribute('rel') ?? '');
}

/**
 * ONDE MORAM AS FOLHAS DA PÁGINA: no `<head>` e como filhas diretas do `<body>`. Em produção a folha PRINCIPAL do app
 * (`index-*.css`: tokens, Tailwind, `@font-face` da Inter) fica no `<body>`, depois do esqueleto do Início
 * (`scripts/vite/esqueletoDoInicio.ts`, `comEsqueleto`); copiar só o `<head>` deixava a janela em "Times", fundo branco e
 * 30 px de altura (auditoria `docs/auditorias/legenda-pip-2026-12-16.md`). Só filhas diretas do `<body>`: um `<style>` dentro
 * de um componente (ou de um SVG) é do componente, não da página.
 */
const FOLHAS_DA_PAGINA = 'head style, head link[rel~="stylesheet"], body > style, body > link[rel~="stylesheet"]';

/** A folha está num dos lugares de onde a janela copia? */
function noLugarDeFolha(no: Node, origem: Document): boolean {
  const pai = no.parentNode;
  return !!pai && (pai === origem.body || pai === origem.head || origem.head.contains(pai));
}

/**
 * O valor com a reserva: `var(--x)` vira `var(--x, <o valor de --x na página>)`. Se a folha que define o token não chegar à
 * janela, a janela usa o valor que a página está usando agora, em vez de cair no branco e na "Times" do navegador.
 * Valor que não é um `var()` simples (ou token que a página também não tem) fica como está.
 */
export function comReserva(valor: string, origem: Document = document, padrao = ''): string {
  const m = /^\s*var\(\s*(--[\w-]+)\s*\)\s*$/.exec(valor);
  if (!m) return valor;
  let daPagina = '';
  try {
    daPagina = (origem.defaultView?.getComputedStyle(origem.documentElement).getPropertyValue(m[1]) ?? '').trim();
  } catch {
    /* sem estilo computado (testes): fica a reserva fixa */
  }
  const reserva = daPagina || padrao;
  return reserva ? `var(${m[1]}, ${reserva})` : valor;
}

/** As reservas fixas, se nem a página tiver o token: o tema claro padrão e a pilha de fontes do app. */
export const RESERVAS_DA_JANELA = {
  canvas: '#e6e2d6',
  ink: '#26241f',
  fonte: '"Inter", "Inter Fallback", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
} as const;

/**
 * O ESTILO CRÍTICO do contêiner da janela, inline (não depende de folha nenhuma): ocupa a janela inteira, com fundo, cor e
 * fonte do tema e reserva para cada um. Antes era `w-screen h-screen` (Tailwind): sem a folha, a altura desabava e a
 * legenda achava que era uma faixa de 30 px.
 */
export function estiloDoConteiner(fundo: string, origem: Document = document): Partial<CSSStyleDeclaration> {
  return {
    position: 'fixed',
    top: '0',
    left: '0',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    display: 'block',
    margin: '0',
    background: comReserva(fundo, origem, fundo.includes('--canvas') ? RESERVAS_DA_JANELA.canvas : ''),
    color: comReserva('var(--ink)', origem, RESERVAS_DA_JANELA.ink),
    fontFamily: `var(--font-body, ${RESERVAS_DA_JANELA.fonte})`,
  };
}

/**
 * O CSS que a PÁGINA já tem desta folha, como texto (as regras do CSSOM: pegam também o que entrou por `insertRule`).
 * `null` = ainda não carregou, ou é de outra origem (sem acesso às regras).
 */
function textoDaFolha(no: HTMLStyleElement | HTMLLinkElement, origem: Document): string | null {
  const folha = no.sheet as (CSSStyleSheet & { href?: string | null }) | null;
  let regras: ArrayLike<{ cssText: string }> | undefined;
  try {
    regras = folha?.cssRules;
  } catch {
    return null; /* outra origem: só o <link> resolve */
  }
  if (!regras) return no.tagName === 'STYLE' ? (no.textContent ?? '') : null;
  const texto = Array.from(regras, (r) => r.cssText).join('\n');
  /* Um <style> com texto e sem regras lidas (o jsdom não monta o CSSOM de tudo): vale o texto dele. */
  if (!texto && no.tagName === 'STYLE') return no.textContent ?? '';
  return absolutizarUrls(texto, folha?.href || origem.baseURI);
}

/**
 * Leva as folhas de estilo, as fontes e o tema para a janela, e CONTINUA levando.
 *
 * POR QUE TEXTO E NÃO O `<link>` (a captura do dono, 29/11/2026: a v2 na PiP do staging SEM ESTILO, "Times" e fundo branco): no
 * build de produção o CSS são `<link rel="stylesheet">`; copiar o `<link>` obrigava a janela, um `about:blank`, a BAIXAR cada
 * folha de novo. Se esse pedido não completa, a janela fica crua. A página já tem as regras carregadas: elas vão como `<style>`,
 * na MESMA ORDEM da cascata; a folha que chega depois (o CSS da v2 sob demanda, o HMR do Vite) vai quando carregar (até lá, um
 * `<link>` provisório tenta a rede); as fontes que a página já carregou vão como `FontFace`. Devolve quem desliga tudo.
 */
export function prepararJanela(win: Window, origem: Document = document, titulo = 'Frasy'): () => void {
  const doc = win.document;
  const copias = new Map<Node, Element>();
  const esperas = new Map<Node, () => void>();

  /** Põe a cópia no lugar certo: antes da cópia da próxima folha da página (na ordem do DOCUMENTO) que já tem cópia. */
  const posicionar = (no: Node, copia: Element) => {
    const folhas = Array.from(origem.querySelectorAll(FOLHAS_DA_PAGINA));
    const i = folhas.indexOf(no as Element);
    const depois = i < 0 ? undefined : folhas.slice(i + 1).find((f) => copias.has(f));
    const ancora = depois ? copias.get(depois) : undefined;
    if (ancora && ancora.parentNode === doc.head) doc.head.insertBefore(copia, ancora);
    else doc.head.appendChild(copia);
  };

  const comoEstilo = (texto: string, no: Element) => {
    const s = doc.createElement('style');
    s.setAttribute('data-copia-de', no.getAttribute('href') || no.getAttribute('data-vite-dev-id') || 'style');
    const media = no.getAttribute('media');
    if (media) s.setAttribute('media', media);
    s.textContent = texto;
    return s;
  };

  const copiar = (no: Node) => {
    if (!ehFolha(no) || copias.has(no)) return;
    const texto = textoDaFolha(no, origem);
    if (texto !== null) {
      const s = comoEstilo(texto, no);
      copias.set(no, s);
      posicionar(no, s);
      return;
    }
    /* Ainda não carregou (ou é de outra origem): um <link> provisório; quando a página carregar, vira texto. */
    const provisorio = doc.importNode(no, true) as Element;
    copias.set(no, provisorio);
    posicionar(no, provisorio);
    const aoCarregar = () => {
      esperas.delete(no);
      const t = textoDaFolha(no, origem);
      const atual = copias.get(no);
      if (t === null || !atual) return;
      const s = comoEstilo(t, no);
      atual.replaceWith(s);
      copias.set(no, s);
    };
    no.addEventListener('load', aoCarregar, { once: true });
    esperas.set(no, () => no.removeEventListener('load', aoCarregar));
  };

  const descartar = (no: Node) => {
    esperas.get(no)?.();
    esperas.delete(no);
    copias.get(no)?.remove();
    copias.delete(no);
  };

  /* Na ordem do documento (a da cascata): o `<head>` primeiro, depois as do `<body>`. */
  origem.querySelectorAll(FOLHAS_DA_PAGINA).forEach(copiar);

  /* As fontes que a página já carregou: a janela não precisa baixá-las (nem esperar por elas para desenhar). */
  try {
    const destino = (doc as Document & { fonts?: FontFaceSet }).fonts;
    const daPagina = (origem as Document & { fonts?: FontFaceSet }).fonts;
    daPagina?.forEach((f) => {
      if (f.status !== 'loaded') return;
      try {
        destino?.add(f);
      } catch {
        /* o navegador recusou: a regra @font-face copiada baixa a fonte */
      }
    });
  } catch {
    /* sem FontFaceSet (testes) */
  }

  doc.documentElement.setAttribute('data-theme', origem.documentElement.getAttribute('data-theme') || 'babel');
  /* O idioma e a direção da interface (o leitor de tela e o árabe), e um título no lugar de "about:blank". */
  const lang = origem.documentElement.getAttribute('lang');
  if (lang) doc.documentElement.setAttribute('lang', lang);
  const dir = origem.documentElement.getAttribute('dir');
  if (dir) doc.documentElement.setAttribute('dir', dir);
  doc.title = titulo;
  /* Menos a do cursor do app: a janela não o tem, e o ponteiro do sistema precisa aparecer nela. */
  doc.documentElement.className = classesQueAtravessam(origem.documentElement.className);
  doc.body.className = origem.body.className;
  /* Sem isto o BODY da janelinha ganha scrollbar próprio e margem padrão que desalinha o layout. */
  doc.body.style.margin = '0';
  doc.body.style.overflow = 'hidden';
  doc.documentElement.style.overflow = 'hidden';

  const obs = new MutationObserver((mudancas) => {
    /* Uma folha MOVIDA (a camada do polimento põe a folha nova antes dela) sai e entra no mesmo lote: a cópia que já existe
       só muda de lugar. Descartar e recriar levaria um <link> recém-movido (com o `sheet` ainda nulo) de volta à rede. */
    const sairam = new Set<Node>();
    const entraram: Node[] = [];
    const ehRaiz = (alvo: Node) => alvo === origem.head || alvo === origem.body;
    for (const m of mudancas) {
      if (m.type !== 'childList' || !ehRaiz(m.target)) continue;
      m.removedNodes.forEach((n) => sairam.add(n));
      m.addedNodes.forEach((n) => entraram.push(n));
    }
    for (const no of entraram) {
      const copia = copias.get(no);
      if (copia && noLugarDeFolha(no, origem)) {
        sairam.delete(no);
        copia.remove();
        posicionar(no, copia);
      } else copiar(no);
    }
    sairam.forEach((no) => {
      if (!noLugarDeFolha(no, origem)) descartar(no);
    });
    for (const m of mudancas) {
      if (m.type === 'childList' && ehRaiz(m.target)) continue;
      /* O texto de um <style> trocou (HMR): a cópia acompanha. */
      const estilo = (m.target.nodeType === Node.TEXT_NODE ? m.target.parentNode : m.target) as Node | null;
      if (!estilo || !ehFolha(estilo)) continue;
      const copia = copias.get(estilo);
      const texto = textoDaFolha(estilo, origem);
      if (texto !== null && copia?.tagName === 'STYLE') copia.textContent = texto;
    }
  });
  obs.observe(origem.head, { childList: true, subtree: true, characterData: true });
  /* O `<body>` só nas filhas diretas: observar a árvore inteira dispararia a cada fala que o app desenha. */
  obs.observe(origem.body, { childList: true });
  return () => {
    obs.disconnect();
    esperas.forEach((f) => f());
    esperas.clear();
  };
}

/** O último tamanho de cada formato, guardado neste navegador. */
export const CHAVE_DOS_TAMANHOS = 'babel.legendasFlutuantes.tamanhos';
/** "Abrir a legenda flutuante ao começar a legendar" (Ajustes da captura). */
export const CHAVE_ABRIR_AO_COMECAR = 'babel.legendasFlutuantes.abrirAoComecar';

export function lerTamanhos(): Partial<Record<Formato, Tamanho>> {
  try {
    return normalizarTamanhos(JSON.parse(localStorage.getItem(CHAVE_DOS_TAMANHOS) || '{}'));
  } catch {
    return {};
  }
}

export function guardarTamanho(formato: Formato, tamanho: Tamanho): void {
  try {
    const todos = { ...lerTamanhos(), [formato]: tamanho };
    localStorage.setItem(CHAVE_DOS_TAMANHOS, JSON.stringify(normalizarTamanhos(todos)));
  } catch {
    /* disco cheio ou bloqueado: abre no tamanho de fábrica da próxima vez */
  }
}

export function lerAbrirAoComecar(): boolean {
  try {
    return localStorage.getItem(CHAVE_ABRIR_AO_COMECAR) === '1';
  } catch {
    return false;
  }
}

export function guardarAbrirAoComecar(ligado: boolean): void {
  try {
    localStorage.setItem(CHAVE_ABRIR_AO_COMECAR, ligado ? '1' : '0');
  } catch {
    /* best-effort */
  }
}

/**
 * Redimensiona a janela aberta para o tamanho INTERNO pedido (`resizeTo` conta a moldura). Só funciona
 * dentro de um gesto da pessoa (o clique na própria janela): uma troca automática muda só o layout.
 */
export function redimensionarJanela(win: Window, tamanho: Tamanho): void {
  try {
    const mx = Math.max(0, win.outerWidth - win.innerWidth);
    const my = Math.max(0, win.outerHeight - win.innerHeight);
    win.resizeTo(Math.round(tamanho.largura + mx), Math.round(tamanho.altura + my));
  } catch {
    /* sem gesto, o navegador recusa: o layout se adapta ao tamanho que ficou */
  }
}
