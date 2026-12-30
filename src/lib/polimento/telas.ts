/**
 * A PÍLULA, A TROCA DE TELA E A ENTRADA — porte de `prototipo.js:154-380`, com os mesmos números.
 *
 * No protótipo a tela é um `innerHTML` que ele mesmo troca; no app quem troca é o React, um instante
 * depois do clique. Por isso a saída segura a tela escondida até a nova chegar (um observador avisa),
 * e só então solta a entrada. Fora isso, cada função é a do protótipo, com a linha de origem.
 *
 * Itens da lista `fidelidade/casca-e-telas.md`: B5–B19.
 */
import type { Chegada } from '../movimento/entradaDaTela';
import { levarMarca } from '../movimento/marcaDoMenu';
import { CURVA, TEMPO } from '../movimento/tempos';
import { anima, EVENTO_DOS_ESTILOS, limpar, MOLA, noSinal, polido, reduz, semMovimentoDeTela } from './base';

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];

/**
 * O jeito de cada tema (a entrada da tela e a viagem da marca do menu) desce logo depois da primeira pintura. Quem trocar de tela
 * antes disso vê o passo da casa; a marca muda de nome no toque de qualquer forma.
 */
let doTema: typeof import('../movimento/jeitoNaTroca') | null = null;
const buscarJeito = () =>
  import('../movimento/jeitoNaTroca').then(
    (m) => void (doTema = m),
    () => undefined,
  );

const telaAtual = () => $('.px-tela');
const trilhoAtual = () => $('.q-trilho');

/* ---- Pílula que desliza: abas e trilho (`prototipo.js:154-211`) ---------------------------------- */

interface Caixa {
  x: number;
  y: number;
  w: number;
  h: number;
}

const ativaDe = (g: HTMLElement) =>
  g.matches('.q-trilho')
    ? $('.q-item[aria-current="page"]', g)
    : g.matches('.st-seg')
      ? $(':scope > [aria-pressed="true"]', g)
      : $('.q-aba[aria-selected="true"], .q-aba[aria-checked="true"]', g);

function medir(g: HTMLElement): Caixa | null {
  const a = ativaDe(g);
  if (!a) return null;
  const rg = g.getBoundingClientRect();
  const ra = a.getBoundingClientRect();
  /* A pílula é filha do trilho, mas o item mora no grupo que ROLA (`.q-trilho-topo`). Com o item rolado
     para fora da área visível do grupo, a pílula apareceria sobre o logo ou sobre o pé: some, e volta
     quando a rolagem trouxer o item de volta (`seguirRolagem`). */
  const topo = g.matches('.q-trilho') ? $('.q-trilho-topo', g) : null;
  if (topo?.contains(a)) {
    const rt = topo.getBoundingClientRect();
    if (ra.top < rt.top - 0.5 || ra.bottom > rt.bottom + 0.5) return null;
  }
  /* No protótipo a pílula é medida ANTES de o painel começar a crescer. No app a medida pode cair no
     meio da animação (o painel está em escala 0,55): a conta desfaz a escala para dar o mesmo número. */
  const k = g.offsetWidth && rg.width ? rg.width / g.offsetWidth : 1;
  return {
    x: (ra.left - rg.left) / k - g.clientLeft + g.scrollLeft,
    y: (ra.top - rg.top) / k - g.clientTop + g.scrollTop,
    w: ra.width / k,
    h: ra.height / k,
  };
}

/** O pedaço da barra que a marca mostra. */
export const recorte = (r: Caixa, w: number, h: number): string =>
  `inset(${r.y}px ${Math.max(0, w - r.x - r.w)}px ${Math.max(0, h - r.y - r.h)}px ${r.x}px round var(--s-r, 6px))`;

/** Onde cada marca do Sinal está PARADA. Enquanto anda, ela não está aqui. */
const parada = new WeakMap<HTMLElement, Caixa>();
const mesmaCaixa = (a: Caixa, b: Caixa) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/**
 * EM MOVIMENTO, a marca cobre a barra inteira e o que anda é o RECORTE: a largura muda de um item para o outro sem layout por
 * quadro e sem esticar os cantos.
 */
function vestirDeRecorte(p: HTMLElement, g: HTMLElement, r: Caixa): void {
  const fim = g.lastElementChild instanceof HTMLElement ? g.lastElementChild : p;
  /* Fileira que rola: a marca vai de ponta a ponta dela (da direita para a esquerda, a ponta é negativa). */
  const x0 = Math.min(0, r.x);
  const w = Math.max(g.clientWidth, fim.offsetLeft + fim.offsetWidth, r.x + r.w) - x0;
  const h = Math.max(g.clientHeight, r.y + r.h);
  Object.assign(p.style, { left: x0 + 'px', top: '0px', width: w + 'px', height: h + 'px', transform: '' });
  p.style.borderRadius = '';
  p.style.clipPath = recorte({ ...r, x: r.x - x0 }, w, h);
}

/**
 * PARADA, ela é uma caixa do tamanho do item. Com o recorte, quem lê a página pelas caixas (o verificador de contraste, por
 * exemplo) via a tinta debaixo de TODAS as opções, e não só da escolhida.
 */
function assentarMarca(p: HTMLElement, r: Caixa): void {
  parada.set(p, r);
  const antes = p.style.transition;
  p.style.transition = 'none';
  Object.assign(p.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', transform: '' });
  p.style.borderRadius = 'var(--s-r, 6px)';
  p.style.clipPath = 'none';
  void p.offsetWidth;
  p.style.transition = antes;
}

function levarMarcaDoSeletor(p: HTMLElement, g: HTMLElement, r: Caixa): void {
  const de = parada.get(p);
  if (p.style.transition === 'none' || reduz()) return assentarMarca(p, r);
  if (de && mesmaCaixa(de, r)) return;
  if (de) {
    p.style.transition = 'none';
    vestirDeRecorte(p, g, de);
    void p.offsetWidth;
    p.style.transition = '';
    parada.delete(p);
  }
  vestirDeRecorte(p, g, r);
  const vez = (p.dataset.vez = String(Number(p.dataset.vez ?? 0) + 1));
  /* Pelo relógio e não por `transitionend`: a transição que não chega a rodar (aba escondida, peça fora da tela) não avisa. */
  setTimeout(() => {
    if (p.dataset.vez === vez && p.isConnected && !parada.has(p)) assentarMarca(p, medir(g) ?? r);
  }, TEMPO.medio + 40);
}

function aplicar(p: HTMLElement, r: Caixa | null): void {
  if (!r) {
    p.style.opacity = '0';
    return;
  }
  p.style.opacity = '1';
  const g = p.parentElement;
  if (noSinal() && g) return levarMarcaDoSeletor(p, g, r);
  parada.delete(p);
  p.style.clipPath = p.style.left = p.style.top = p.style.borderRadius = '';
  p.style.width = r.w + 'px';
  p.style.height = r.h + 'px';
  p.style.transform = `translate(${r.x}px, ${r.y}px)`;
}

/** Rolando o grupo do trilho, a pílula acompanha o item (ou some, se ele sair da área visível). */
const topoComEscuta = new WeakSet<Element>();
function seguirRolagem(g: HTMLElement, p: HTMLElement): void {
  const topo = g.matches('.q-trilho') ? $('.q-trilho-topo', g) : null;
  if (!topo || topoComEscuta.has(topo)) return;
  topoComEscuta.add(topo);
  topo.addEventListener(
    'scroll',
    () => {
      const pilula = $(':scope > .px-pilula', g) ?? p;
      pilula.style.transition = 'none';
      aplicar(pilula, medir(g));
      void pilula.offsetWidth;
      pilula.style.transition = '';
    },
    { passive: true },
  );
}

/**
 * O SELETOR QUE TROCA DE TELA CONSIGO (Hoje | Palavras, em Cartões): cada lado é uma tela inteira, com a sua barra e o seu
 * seletor, iguais no mesmo lugar. A tinta do novo parte de onde estava a do antigo, e a barra não esmaece: para quem olha, ela
 * nunca saiu. Vale só dentro da mesma tela do menu (`vez`); vindo de outra, não há o que continuar.
 */
const ultimaDoSeletor = new Map<string, { p: HTMLElement; r: Caixa; vez: number }>();
const nomeDoSeletor = (g: HTMLElement) =>
  noSinal() && g.matches('.st-bar > .st-seg') ? g.getAttribute('aria-label') : null;

function continuarSeletor(g: HTMLElement): Caixa | null {
  const antes = ultimaDoSeletor.get(nomeDoSeletor(g) ?? '');
  if (!antes || antes.p.isConnected || antes.vez !== vezDaTela) return null;
  const barra = g.parentElement;
  if (barra) barra.style.animation = 'none';
  return antes.r;
}

function porPilula(g: HTMLElement): void {
  if (!polido()) return;
  let p = $(':scope > .px-pilula', g);
  if (!p) {
    p = document.createElement('span');
    p.className = 'px-pilula';
    p.setAttribute('aria-hidden', 'true');
    g.prepend(p);
    g.classList.add('px-com-pilula');
    p.style.transition = 'none';
    aplicar(p, continuarSeletor(g) ?? medir(g));
    void p.offsetWidth;
    p.style.transition = '';
  }
  const r = medir(g);
  aplicar(p, r);
  const nome = nomeDoSeletor(g);
  if (nome && r) ultimaDoSeletor.set(nome, { p, r, vez: vezDaTela });
  seguirRolagem(g, p);
}

function tirarPilulas(): void {
  $$('.px-pilula').forEach((p) => p.remove());
  $$('.px-com-pilula').forEach((g) => g.classList.remove('px-com-pilula'));
}

function reposicionar(): void {
  for (const p of $$('.px-pilula')) {
    if (!p.parentElement) continue;
    p.style.transition = 'none';
    aplicar(p, medir(p.parentElement));
    void p.offsetWidth;
    p.style.transition = '';
  }
}

/* ---- O trilho responde no toque (`prototipo.js:217-228`) ----------------------------------------- */

let itemDoTrilho: Element | null = null;

/** O ícone do destino escolhido salta: 620 ms na mola (`prototipo.js:225-227`). */
function saltarIcone(alvo: Element | null): void {
  if (!alvo || alvo === itemDoTrilho) return;
  const primeiraVez = itemDoTrilho === null;
  itemDoTrilho = alvo;
  if (primeiraVez || !polido() || reduz()) return;
  const svg = alvo.querySelector('svg');
  if (svg)
    anima(svg, [{ transform: 'scale(0.6) rotate(-14deg)' }, { transform: 'scale(1) rotate(0deg)' }], {
      d: 620,
      e: MOLA,
    });
}

/**
 * O botão do trilho que responde por uma rota. Na barra de cinco, o "Praticar" responde por duas
 * (Cartões e Jogar): a segunda vem em `data-px-tambem` (`marcarTrilho`, `cartoes3.js:66-78`).
 */
const itemDaRota = (trilho: ParentNode, rota: string): HTMLElement | null =>
  $(`.q-item[data-px-rota="${CSS.escape(rota)}"], .q-item[data-px-tambem="${CSS.escape(rota)}"]`, trilho);

/** O nome do menu do Sinal que responde por uma rota (`NOMES`, em `CabecalhoSimples`). */
const nomeNoMenu = (rota: string): string =>
  rota === 'interprete' ? 'capture' : rota === 'analysis' ? 'library' : rota === 'leituraAtiva' ? 'livros' : rota;

/** Marca o destino no trilho já no toque, antes de a tela trocar (`prototipo.js:240`). */
function marcarTrilho(rota: string): void {
  if (noSinal()) {
    const nav = $('.s-nav');
    const nome = nav && $(`[data-px-rota="${CSS.escape(nomeNoMenu(rota))}"]`, nav);
    const m = doTema;
    if (nome) levarMarca(nav, nome, !reduz(), m ? (...a) => m.viajarMarca(m.jeitoAgora().marca, ...a) : undefined);
    return;
  }
  const trilho = trilhoAtual();
  if (!trilho) return;
  const alvo = itemDaRota(trilho, rota) ?? $('.q-mais-botao', trilho);
  for (const b of $$('.q-item', trilho)) b.removeAttribute('aria-current');
  alvo?.setAttribute('aria-current', 'page');
  porPilula(trilho);
  saltarIcone(alvo);
}

/* A posição no menu de quem não tem botão: a Biblioteca, que a barra de cinco esconde, continua em
   quarto (`CT_NAV.a.itens`, `cartoes3.js:14`). */
const FORA_DA_BARRA = { library: 3 } as const;

/** A ordem do menu decide o lado: quem vem antes sai para baixo (`prototipo.js:232, 236`). */
function ordem(rota: string): number {
  if (noSinal()) return ordemNoSinal(rota);
  const trilho = trilhoAtual();
  const i = trilho
    ? $$('.q-item[data-px-rota]', trilho).findIndex((b) => b.dataset.pxRota === rota || b.dataset.pxTambem === rota)
    : -1;
  /* No celular a Biblioteca sai da barra e vai para o "Mais", mas continua na ordem do menu. */
  if (i < 0 && rota in FORA_DA_BARRA) return FORA_DA_BARRA[rota as keyof typeof FORA_DA_BARRA];
  return i < 0 ? 7 : i;
}

/** No Sinal o menu é a fileira de nomes do alto (`.s-nav`); -1 para quem não está nela (Ajustes, Ajuda, um livro aberto). */
function ordemNoSinal(rota: string): number {
  return $$('.s-nav [data-px-rota]').findIndex((b) => b.dataset.pxRota === nomeNoMenu(rota));
}

/**
 * O PASSO DA TROCA NO SINAL. Os nomes do menu ficam lado a lado, então a tela anda para o lado do nome tocado; quem não está
 * no menu sobe. É o mesmo sentido na saída (`px` negativo) e na entrada: as duas leem como um movimento só.
 */
export function passoDaTroca(de: number, para: number, px: number): string {
  if (de < 0 || para < 0 || de === para) return `translateY(${px}px)`;
  const rtl = document.documentElement.dir === 'rtl';
  return `translateX(${para < de !== rtl ? -px : px}px)`;
}

/* ---- Entrada (`prototipo.js:278-360`) ------------------------------------------------------------ */

const ENTRA = (y: number): Keyframe[] => [
  { opacity: 0, transform: `translateY(${y}px) scale(0.96)`, filter: 'blur(8px)' },
  { opacity: 1, transform: 'translateY(0) scale(1)', filter: 'blur(0)' },
];

/**
 * A TELA INTEIRA ENTRA SÓ COM OPACIDADE E UM PASSO CURTO (auditoria de 23/10/2026, B2). Antes ela usava a
 * `ENTRA` dos blocos: escala, 28 px e `blur(8px)` na `.px-tela` inteira por 620 ms. O desfoque e a escala
 * na tela toda borravam tudo junto, e a tela transformada virava o bloco de contenção dos filhos `fixed`
 * (o Intérprete ficava 108 px à direita, B1). Nos blocos (peças) a `ENTRA` continua.
 */
const ENTRA_A_TELA = (y: number): Keyframe[] => [
  { opacity: 0, transform: `translateY(${y}px)` },
  { opacity: 1, transform: 'translateY(0)' },
];

/** A tela que já traz a entrada dela (a conversa do Intérprete, `entradaDaConversa`): a camada não a anima. */
const temEntradaPropria = (tela: HTMLElement) => !!$('.int', tela);

/** Quem está fora da vista espera: entra quando a rolagem chegar nele (`prototipo.js:283-294`). */
let olheiro: IntersectionObserver | null = null;
function olhar(): IntersectionObserver {
  olheiro ??= new IntersectionObserver(
    (es) => {
      let i = 0;
      for (const e of es) {
        if (!e.isIntersecting) continue;
        olheiro?.unobserve(e.target);
        (e.target as HTMLElement).style.opacity = '';
        anima(e.target, ENTRA(34), { d: 680, atraso: i++ * 70 });
      }
    },
    { threshold: 0.12 },
  );
  return olheiro;
}

/**
 * O título entra palavra por palavra e a sobrancelha pela esquerda (`prototipo.js:296-315`).
 *
 * O `<h1>` é do React: os nós de texto dele saem enquanto as palavras sobem e VOLTAM quando a última
 * pousa, para um título que mude depois continuar sendo atualizado por quem o desenhou.
 */
function revelarTitulo(tela: HTMLElement): void {
  const h1 = $('.q-cab h1, .cab h1', tela);
  if (!h1 || h1.children.length || reduz()) return;
  const palavras = (h1.textContent ?? '').trim().split(/\s+/).filter(Boolean);
  if (!palavras.length) return;
  const originais = [...h1.childNodes];
  h1.textContent = '';
  let ultima: Animation | null = null;
  palavras.forEach((p, i) => {
    const caixa = document.createElement('span');
    caixa.className = 'px-pal';
    const dentro = document.createElement('span');
    dentro.textContent = p;
    caixa.append(dentro);
    h1.append(caixa, i < palavras.length - 1 ? ' ' : '');
    ultima = anima(
      dentro,
      [{ transform: 'translateY(115%) rotate(7deg)' }, { transform: 'translateY(0) rotate(0deg)' }],
      {
        d: 760,
        atraso: 60 + i * 75,
      },
    );
  });
  const devolver = () => {
    if (h1.querySelector('.px-pal')) h1.replaceChildren(...originais);
  };
  (ultima as Animation | null)?.finished.then(devolver, devolver);
  const sobre = $('.q-cab .q-sobre, .cab .sobrancelha', tela);
  if (sobre)
    anima(
      sobre,
      [
        { opacity: 0, transform: 'translateX(-14px)' },
        { opacity: 1, transform: 'translateX(0)' },
      ],
      {
        d: 520,
      },
    );
}

/** Os blocos que entram em cascata (`prototipo.js:317-326`). */
function pecas(tela: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  const abre = (b: HTMLElement) => {
    if (b.matches('.q-grade')) out.push(...([...b.children] as HTMLElement[]));
    else if (b.matches('.q-secao') && $(':scope > .q-grade', b)) ([...b.children] as HTMLElement[]).forEach(abre);
    else out.push(b);
  };
  new Set($$('.q-palco > *, .tela > *', tela)).forEach(abre);
  return out.filter((b) => b.offsetParent && !b.matches('.q-cab, .cab'));
}

/** A tela entra: título, depois os blocos, 60 ms um do outro (`prototipo.js:328-344`). */
function entrar(tela: HTMLElement, dir: number, passo: string, chegada?: Omit<Chegada, 'passo'>): void {
  /* Menos movimento: a tela aparece de uma vez (antes havia um esmaecer de 160 ms). */
  if (semMovimentoDeTela()) return;
  /* Uma entrada só: a conversa do Intérprete entra pelas metades; animar a raiz junto eram duas
     animações desencontradas (B2). */
  if (temEntradaPropria(tela)) return;
  /* No Sinal a tela chega inteira e de uma vez: a cascata do desenho antigo (700 ms por bloco, 60 ms entre um e outro) fazia
     toda troca levar perto de 1 s, mesmo com os dados já na mão (28/12/2026). */
  if (noSinal()) {
    if (doTema && chegada) {
      const { tela: pedido, passo: ritmo } = doTema.jeitoAgora();
      /* no tema com lugar vivo quem faz a troca é o lugar (a película, a rajada, a onda): a faixa de tinta por cima dele sobra */
      const jeito = pedido === 'faixa' && $('.sinal-cena-viva') ? 'sobe' : pedido;
      if (jeito !== 'sobe' || ritmo !== 'firme') return doTema.chegarTela(tela, jeito, ritmo, { passo, ...chegada });
    }
    /* Nas telas de `.st` cada parte já esmaece ao montar (`mv-esmaece`, em `movimentoCasca.css`), inclusive a que chega depois com os dados: aqui só o
       passo. Com a opacidade nas duas camadas a tela entrava duas vezes. */
    const some = $('.st', tela) ? {} : { opacity: 0 };
    const fica = $('.st', tela) ? {} : { opacity: 1 };
    anima(
      tela,
      [
        { ...some, transform: passo },
        { ...fica, transform: 'none' },
      ],
      { d: TEMPO.curto + 20, e: CURVA.entra },
    );
    return;
  }
  revelarTitulo(tela);
  const lista = pecas(tela);
  if (!lista.length) anima(tela, ENTRA_A_TELA(10 * dir), { d: 240 });
  let i = 0;
  for (const b of lista) {
    if (b.getBoundingClientRect().top < innerHeight - 20) {
      anima(b, ENTRA(30 * dir), { d: 700, atraso: 90 + Math.min(i++, 12) * 60 });
    } else {
      b.style.opacity = '0';
      olhar().observe(b);
    }
  }
}

/* ---- Troca de tela (`prototipo.js:230-275`) ------------------------------------------------------ */

let vezDaTela = 0;
/** Uma navegação está no ar: a próxima tela que montar é a dela. */
let chegando: {
  dir: number;
  tipo: 'clique' | 'teclado';
  solta: number;
  passo?: string;
  lado?: Chegada['lado'];
} | null = null;
/** O último toque: é dele que a tela nova nasce nos temas em que ela se abre. */
let toque: Chegada['toque'];
let ultimaTecla = 0;
let ultimoPonteiro = 0;

/**
 * Troca de tela com saída: a de antes some para o lado do destino (150 ms, `ease-out`, 18 px, 0,985) e só
 * então `trocar` roda. Navegação pelo teclado não anima; só a última vale. O desfoque de 5 px do protótipo
 * saiu (auditoria de 23/10/2026, B2): a troca de tela nunca desfoca a tela inteira.
 */
/* QUANTO A TELA NOVA LEVA PARA MONTAR (ms), aprendido a cada troca. A saída é opacidade e transformação, que
   o navegador anima SEM a linha principal: a montagem da tela nova pode rodar por baixo do fim da saída. Se
   `trocar` só rodasse depois dos 150 ms, em máquina lenta a tela ficava vazia durante toda a montagem (CI, 4x
   mais lenta: ~170 ms). Então a troca começa `SAIDA - montagem` ms depois do toque: a tela nova monta
   enquanto a antiga termina de sumir. Começa em 100 (máquina média) e se ajusta pelas medidas reais. */
const SAIDA_MS = 150;
/* No Sinal a troca não espera a saída: a tela nova monta por baixo, e a de antes leva para sumir o tempo que a montagem
   costuma levar neste aparelho, entre estes dois. Com os 70 ms fixos de antes ela sumia cedo e a tela ficava vazia. */
const SAIDA_NO_SINAL_MS = [90, 170] as const;
let montagemMs = 100;
let trocaEm: number | null = null;

export function trocarDeTela(proxima: string, atual: string, trocar: () => void): void {
  const tela = telaAtual();
  const tipo = ultimaTecla > ultimoPonteiro ? 'teclado' : 'clique';
  const vez = ++vezDaTela;
  const dir = ordem(proxima) < ordem(atual) ? -1 : 1;
  /* Uma troca anterior que não chegou (outra navegação passou na frente) não vira medida. */
  trocaEm = null;
  if (!tela || !polido() || proxima === atual) return trocar();
  if (chegando) clearTimeout(chegando.solta);
  /* Rede de segurança: se nenhuma tela nova montar (destino sem conteúdo), a de agora reaparece. */
  const solta = window.setTimeout(() => {
    chegando = null;
    trocaEm = null;
    limpar(tela);
  }, 4000);
  chegando = { dir, tipo, solta };
  const [i, j] = [ordem(atual), ordem(proxima)];
  if (noSinal()) {
    chegando.passo = passoDaTroca(i, j, 10);
    const rtl = document.documentElement.dir === 'rtl';
    chegando.lado = i < 0 || j < 0 || i === j ? 0 : j < i !== rtl ? -1 : 1;
  }
  const sair = !semMovimentoDeTela() && tipo === 'clique' && !!tela.firstElementChild;
  if (!sair) return trocar();
  /* `livros:lendo`: a leitura é outra tela, com o mesmo item do menu. */
  marcarTrilho(proxima.split(':')[0]);
  limpar(tela);
  let feito = false;
  const fim = () => {
    if (feito || vez !== vezDaTela) return;
    feito = true;
    trocaEm = performance.now();
    trocar();
  };
  if (noSinal()) {
    /* Um quadro antes de montar: a saída, o fio do menu e o botão que afunda já estão na placa de vídeo quando a montagem
       ocupa a linha principal. O relógio garante a troca com a aba em segundo plano, que não pinta quadros. */
    requestAnimationFrame(() => window.setTimeout(fim, 0));
    window.setTimeout(fim, 60);
    const [min, max] = SAIDA_NO_SINAL_MS;
    anima(tela, [{ opacity: 0, transform: passoDaTroca(i, j, -6) }], {
      d: Math.min(max, Math.max(min, montagemMs)),
      e: 'ease-out',
      fill: 'forwards',
    }).finished.catch(() => undefined);
    return;
  }
  /* A navegação nunca fica presa à animação: numa aba em segundo plano o navegador congela as
     animações e a promessa não chega. O relógio garante a troca. */
  window.setTimeout(fim, Math.min(400, Math.max(0, SAIDA_MS - montagemMs)));
  anima(tela, [{ opacity: 0, transform: `translateY(${-18 * dir}px) scale(0.985)` }], {
    d: SAIDA_MS,
    e: 'ease-out',
    fill: 'forwards',
  }).finished.then(fim, fim);
}

/**
 * A tela chegou só com o esqueleto de carregamento. Quando o conteúdo de verdade entra NO MESMO palco
 * (sem montar tela nova), ninguém avisava, e telas como o Vocabulário nunca entravam animadas: o
 * olheiro abaixo roda a entrada assim que o último esqueleto some.
 */
let aEspera: MutationObserver | null = null;
function esperarOConteudo(tela: HTMLElement): void {
  aEspera?.disconnect();
  const olho = new MutationObserver(() => {
    if (!tela.isConnected) return void olho.disconnect();
    if ($('.q-esqueleto', tela)) return;
    olho.disconnect();
    if (aEspera === olho) aEspera = null;
    chegou(tela);
  });
  olho.observe(tela, { childList: true, subtree: true });
  aEspera = olho;
}

/** Uma tela nova montou dentro de `.px-tela`. */
function chegou(tela: HTMLElement): void {
  /* A montagem conta até a tela aparecer, com esqueleto ou não: a espera pelos dados (ou pelo pedaço, na
     primeira visita) não é montagem. Cada medida vale até 200 ms, para uma troca lenta não zerar a saída
     das próximas. */
  if (trocaEm !== null) {
    montagemMs = (montagemMs + Math.min(200, performance.now() - trocaEm)) / 2;
    trocaEm = null;
  }
  /* O app carrega dados e o protótipo não: enquanto a tela é só o esqueleto de carregamento, ela aparece
     sem cerimônia, e a entrada fica guardada para o conteúdo de verdade. */
  /* No Sinal a moldura da tela (`.st`) é a mesma antes e depois dos dados: ela entra já, e o que chega depois só esmaece. */
  if ($('.q-esqueleto', tela) && !(noSinal() && $('.st', tela))) {
    limpar(tela);
    esperarOConteudo(tela);
    return;
  }
  aEspera?.disconnect();
  aEspera = null;
  const de = chegando;
  if (de) clearTimeout(de.solta);
  chegando = null;
  olheiro?.disconnect();
  limpar(tela);
  if (!polido() || de?.tipo === 'teclado') return;
  /* Só a tela `jogo` antiga do protótipo ficava no título (`prototipo.js:273`); a partida entra inteira. */
  const passo = de?.passo ?? passoDaTroca(-1, -1, 8 * (de?.dir ?? 1));
  entrar(tela, de?.dir ?? 1, passo, de ? { lado: de.lado ?? 0, toque } : undefined);
}

/**
 * As telas de dentro do Jogar (lobby, antessala, rodada, fim) trocam fora da navegação: quem as troca
 * (`sairDaTelaDoJogar`, `jogos.ts`) avisa de que lado a próxima entra.
 */
export function anunciarChegada(dir: number): void {
  if (chegando) clearTimeout(chegando.solta);
  const solta = window.setTimeout(() => (chegando = null), 4000);
  chegando = { dir, tipo: 'clique', solta };
}

/* ---- Aba primária: o painel entra pelo lado (`prototipo.js:362-380`) ----------------------------- */

/* As três do protótipo (`prototipo.js:88-92`); `.q-aju` é o palco dos Ajustes no app. */
/* O Vocabulário (`.qv-abas`) e as telas de conta (`.qc > .q-abas`: Perfil, Planos) não existem no
   protótipo com abas primárias próprias; entram aqui para o painel não trocar a seco só nelas. */
const PRIMARIA = '.qe-abas, .qp-abas, .qv-abas, .qc > .q-abas:not(.q-seg), .q-aju .q-abas:not(.q-seg)';
const indiceDaAba = new WeakMap<Element, number>();

function entrarAba(g: HTMLElement): void {
  const abas = $$('.q-aba', g);
  const agora = abas.findIndex((a) => a.matches('[aria-selected="true"], [aria-checked="true"]'));
  const antes = indiceDaAba.get(g);
  indiceDaAba.set(g, agora);
  if (antes === undefined || antes === agora || agora < 0 || !polido()) return;
  const dirAba = agora < antes ? -1 : 1;
  let topo: HTMLElement = g;
  while (topo.parentElement && !topo.parentElement.matches('.q-palco, .tela, .px-tela')) topo = topo.parentElement;
  let i = 0;
  for (let n = topo.nextElementSibling; n; n = n.nextElementSibling) {
    if (noSinal()) {
      /* A aba é troca de todo dia: um passo curto para o lado dela, tudo junto, sem desfoque. */
      const quadros = reduz()
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, transform: `translateX(${12 * dirAba}px)` },
            { opacity: 1, transform: 'none' },
          ];
      anima(n, quadros, { d: reduz() ? 150 : TEMPO.curto + 20, e: CURVA.entra });
      continue;
    }
    anima(
      n,
      reduz()
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, transform: `translateX(${70 * dirAba}px)`, filter: 'blur(8px)' },
            { opacity: 1, transform: 'translateX(0)', filter: 'blur(0)' },
          ],
      { d: 560, atraso: Math.min(i++, 5) * 60 },
    );
  }
}

/* ---- Instalação --------------------------------------------------------------------------------- */

const ehDaPilula = (n: Node) => n instanceof Element && n.classList.contains('px-pilula');
/* Quem tem pílula (as barras de abas e o trilho) e as abas primárias, que nem sempre são `.q-abas`. */
const COM_PILULA = `.q-abas, .st-seg, .q-trilho, ${PRIMARIA}`;
/* O que a camada pendura num botão sem mexer no tamanho dele (a luz, a onda do toque: `ponteiro.ts`). */
const semCaixa = (n: Node) => n instanceof Element && n.matches('.px-pilula, .px-luz, .px-onda-caixa');
/** A mutação pode ter mudado o lugar ou o tamanho de uma pílula: mexeu dentro de uma barra, ou trouxe uma. */
function mexeNasPilulas(m: MutationRecord): boolean {
  const nos = [...m.addedNodes, ...m.removedNodes];
  if (m.target instanceof Element && m.target.closest(COM_PILULA)) return !nos.every(semCaixa);
  return nos.some((n) => n instanceof Element && (n.matches(COM_PILULA) || !!n.querySelector(COM_PILULA)));
}
/* Diálogo e painel não são tela: abrir os Recordes por cima do lobby não refaz a entrada do lobby. */
const ehTelaNova = (n: Node): n is HTMLElement =>
  n instanceof HTMLElement &&
  !n.matches('dialog, .q-mais-fundo') &&
  !n.classList.contains('carregando-da-tela') &&
  !n.closest('.px-pal');

/**
 * Liga a pílula, a troca e a entrada enquanto a casca do desenho novo estiver montada. Devolve como
 * desligar.
 */
export function instalarTelas(): () => void {
  window.setTimeout(() => void buscarJeito(), 1200);
  let pedido = 0;
  let telaNova = false;
  let abasMexidas = new Set<HTMLElement>();
  /*
   * AS PÍLULAS SÓ SÃO MEDIDAS QUANDO PODEM TER MUDADO (auditoria de desempenho de 10/10/2026, G5). Antes,
   * toda mutação do documento (uma fala nova, a luz que entra num botão, um aviso) media todas as barras
   * de abas e o trilho com `getBoundingClientRect`: 54 a 78 ms por interação no celular médio. Agora só
   * mede quando uma aba ou o destino muda, quando uma barra entra ou muda por dentro, quando a camada
   * liga, e quando uma barra muda de tamanho (o `ResizeObserver` abaixo). A posição e a mola são as mesmas.
   */
  let pilulasSujas = true;
  const vigiadas = new Set<HTMLElement>();
  const tamanhos =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          pilulasSujas = true;
          pedir();
        });
  const vigiar = (g: HTMLElement) => {
    if (!tamanhos || vigiadas.has(g)) return;
    vigiadas.add(g);
    tamanhos.observe(g);
  };

  const atualizar = () => {
    pedido = 0;
    if (!polido()) tirarPilulas();
    else if (pilulasSujas) {
      for (const g of vigiadas)
        if (!g.isConnected) {
          vigiadas.delete(g);
          tamanhos?.unobserve(g);
        }
      const trilho = trilhoAtual();
      if (trilho) {
        porPilula(trilho);
        saltarIcone(ativaDe(trilho));
        vigiar(trilho);
      }
      for (const g of $$('.q-abas, .st-seg')) {
        porPilula(g);
        vigiar(g);
      }
    }
    for (const g of abasMexidas) if (g.isConnected) entrarAba(g);
    abasMexidas = new Set();
    const tela = telaAtual();
    if (telaNova && tela) chegou(tela);
    telaNova = false;
    /* Aba primária nova só chega junto com uma barra (a mesma marca das pílulas). */
    if (pilulasSujas) for (const g of $$(PRIMARIA)) if (!indiceDaAba.has(g)) entrarAba(g);
    pilulasSujas = false;
  };
  const pedir = () => {
    if (!pedido) pedido = requestAnimationFrame(atualizar);
  };

  /* O QUE NÃO É DA CAMADA NÃO PEDE QUADRO: a mutação que não troca de tela, não mexe em aba e não toca em
     barra nenhuma (cada fala nova da captura, com centenas na tela) acaba aqui, sem `atualizar`. Antes cada
     uma pedia um quadro e uma varredura do documento, que crescia com ele. */
  const observador = new MutationObserver((mudancas) => {
    const tela = telaAtual();
    for (const m of mudancas) {
      if (m.type === 'attributes') {
        /* `aria-pressed` está em todo botão de ligar do app: só interessa o do seletor. */
        if (m.attributeName === 'aria-pressed' && !(m.target as Element).parentElement?.matches('.st-seg')) continue;
        pilulasSujas = true;
        const g = (m.target as Element).closest<HTMLElement>(PRIMARIA);
        if (g && m.attributeName !== 'aria-current') abasMexidas.add(g);
        continue;
      }
      if ([...m.addedNodes, ...m.removedNodes].every(ehDaPilula)) continue;
      if (!pilulasSujas && mexeNasPilulas(m)) pilulasSujas = true;
      if (!tela || !tela.contains(m.target)) continue;
      for (const n of m.addedNodes) {
        if (!ehTelaNova(n)) continue;
        /* Tela nova: um filho direto de `.px-tela` (a navegação) ou um palco que montou mais fundo
           (as telas de dentro do Jogar trocam sem passar pela navegação). */
        if (m.target === tela || n.matches('.q-palco, .tela') || n.querySelector('.q-palco, .tela')) telaNova = true;
      }
    }
    if (pilulasSujas || telaNova || abasMexidas.size) pedir();
  });
  observador.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['aria-selected', 'aria-checked', 'aria-current', 'aria-pressed', 'data-px'],
  });
  const daMarca = new MutationObserver(() => {
    pilulasSujas = true;
    pedir();
  });
  daMarca.observe(document.documentElement, { attributes: true, attributeFilter: ['data-px'] });

  /* Borda de rolagem: o degradê aparece depois de 6 px (`prototipo.js:266`, `polimento.css:195-208`). */
  const aoRolar = (e: Event) => {
    const alvo = e.target;
    /* O grupo de cima do trilho rolou (janela baixa): a pílula, que mora no trilho, acompanha o item. */
    if (alvo instanceof HTMLElement && alvo.matches('.q-trilho-topo')) requestAnimationFrame(reposicionar);
    if (!(alvo instanceof HTMLElement) || !alvo.matches('.q-palco, .rolagem')) return;
    alvo.closest('main')?.toggleAttribute('data-px-rolou', alvo.scrollTop > 6);
  };
  const aoRedimensionar = () => requestAnimationFrame(reposicionar);
  const aoTeclar = () => (ultimaTecla = performance.now());
  const aoApontar = (e: PointerEvent) => {
    ultimoPonteiro = performance.now();
    const peca = (e.target as Element | null)?.closest?.('button, a, li, [role="button"]');
    toque = { x: e.clientX, y: e.clientY, caixa: peca?.getBoundingClientRect() ?? null };
  };

  document.addEventListener('scroll', aoRolar, { capture: true, passive: true });
  window.addEventListener('resize', aoRedimensionar);
  window.addEventListener('keydown', aoTeclar, { capture: true });
  window.addEventListener('pointerdown', aoApontar, { capture: true, passive: true });
  document.fonts?.ready.then(reposicionar).catch(() => undefined);
  document.addEventListener(EVENTO_DOS_ESTILOS, reposicionar);
  pedir();

  return () => {
    observador.disconnect();
    daMarca.disconnect();
    tamanhos?.disconnect();
    olheiro?.disconnect();
    olheiro = null;
    itemDoTrilho = null;
    document.removeEventListener('scroll', aoRolar, { capture: true });
    window.removeEventListener('resize', aoRedimensionar);
    document.removeEventListener(EVENTO_DOS_ESTILOS, reposicionar);
    window.removeEventListener('keydown', aoTeclar, { capture: true });
    window.removeEventListener('pointerdown', aoApontar, { capture: true });
    if (pedido) cancelAnimationFrame(pedido);
    tirarPilulas();
  };
}
