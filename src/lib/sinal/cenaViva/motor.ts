import { assinarCenas, cenaPedida, type Pedido } from '../cenas';
import { aoMudarOTema, coresDoCenario } from '../coresDoTema';
import { assinarGosto, gosto } from '../gosto';
import { acaso, type Caixa, campoDeSilencio, liso, mist, momentoDe, viagem } from './contas';
import { aVivaCuida } from './daVez';
import { criarFolha, ECOS, type FolhaDoMotor, vultoDe } from './folha';
import { type Gravura, gravura, POR_GRAO } from './gravura';
import { pincel2D, pincelWebGL } from './pincel';
import type { CenaViva, Grao, Momento } from './tipos';

/** Trinta quadros por segundo bastam para neve, folha e onda, e custam a metade. */
const QUADRO_MS = 1000 / 30 - 3;
/** Sem ninguém mexendo e sem som, a cena para (e para de gastar). */
const REPOUSA_MS = 90_000;
/** O instante do quadro parado: um em que tudo já se espalhou. */
export const INSTANTE = 7.3;

interface Erguido {
  momento: Exclude<Momento, 'som'>;
  g: Gravura | null;
  e: number;
  vulto: Float32Array | null;
  onde: string;
  pouso: string;
}

/** Tudo o que se lê ou se toca agora: a caixa de cada texto e de cada controle à vista. */
function caixasDoQueSeLe(raiz: ParentNode): Caixa[] {
  const l: Caixa[] = [];
  const junta = (r: DOMRect, x: number, y: number) => {
    if (r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight)
      l.push({ x: r.left - x, y: r.top - y, w: r.width + 2 * x, h: r.height + 2 * y });
  };
  const anda = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const faixa = document.createRange();
  for (let n = anda.nextNode(), i = 0; n && i < 500; n = anda.nextNode()) {
    if (!n.nodeValue?.trim() || n.parentElement?.closest('[aria-hidden=true], option')) continue;
    i++;
    faixa.selectNodeContents(n);
    junta(faixa.getBoundingClientRect(), 8, 2);
  }
  for (const e of raiz.querySelectorAll('button, input, textarea, select')) junta(e.getBoundingClientRect(), 2, 2);
  return l;
}

/** Põe um objeto na folha: cada bolinha sai da matéria do cenário, sobe em arco e pousa no lugar dela. */
export function erguer(
  f: FolhaDoMotor,
  cena: CenaViva,
  o: { g: Gravura; e: number; cx: number; cy: number; alto: number },
) {
  const { pontos } = o.g;
  const grao: Grao = { x: 0, y: 0, r: 0, a: 1, cor: 0 };
  const guardado = [f.silencio, f.vulto] as const;
  f.vulto = null;
  for (let i = 0; i < pontos.length; i += POR_GRAO) {
    const s = acaso(i);
    const e = o.e > 0.999 ? 1 : viagem(o.e, pontos[i + 1], s);
    if (e <= 0) continue;
    grao.x = o.cx + pontos[i] * o.alto;
    grao.y = o.cy + pontos[i + 1] * o.alto;
    /* a beira acesa e o miolo ralo: é o que dá volume, e o que faz o objeto ser da mesma matéria que o lugar */
    const beira = pontos[i + 4];
    grao.r = pontos[i + 2] * o.alto * (0.64 + 0.26 * beira);
    grao.a = 0.52 + 0.46 * beira;
    grao.cor = pontos[i + 3] as Grao['cor'];
    cena.mexe?.(f, grao, pontos[i], pontos[i + 1], s, o.alto);
    if (e < 1) {
      const [mx, my] = cena.materia(f, acaso(i + 7), acaso(i + 13));
      if (cena.viaja) cena.viaja(f, grao, mx, my, e, s);
      else {
        const arco = Math.sin(e * Math.PI);
        grao.x = mist(mx, grao.x, e) + arco * (s - 0.5) * 90 * f.u;
        grao.y = mist(my, grao.y, e) - arco * 26 * f.u * s;
      }
      grao.a *= Math.min(1, e * 2.4);
      grao.r = mist(1.1, grao.r, e);
    }
    /* pousado, ele é a própria figura e nada o cala; em voo, ou solto abaixo do chão, respeita o texto como todo mundo */
    f.silencio = o.e > 0.98 && grao.y < f.chao + 46 * f.u ? null : guardado[0];
    f.p(grao.x, grao.y, grao.r, grao.cor, grao.a);
  }
  [f.silencio, f.vulto] = guardado;
}

/** Quantas fileiras de bolinhas, e o tamanho e o pouso do objeto deste momento. */
export function medidaDoObjeto(f: FolhaDoMotor, cena: CenaViva, m: Exclude<Momento, 'som'>, forma: number) {
  const o = cena.objetos[m];
  const j = o.solto ? cena.janela?.(f) : undefined;
  if (j) return { alto: Math.min(j.h, j.w / forma) * (o.tamanho ?? 1), cy: j.y };
  /* de pé, ele está um passo à frente da linha do chão */
  const pe = (cena.pe?.(f) ?? f.chao + 44 * f.u) - (o.sobe ?? 0) * f.u;
  const livre = Math.max(40, pe - f.topo - 6 * f.u);
  const alto = Math.min(
    livre * 0.96,
    Math.max(f.lugar.h, 230 * f.u) * (o.tamanho ?? 1),
    (f.lugar.w * 0.86) / forma,
    380 * f.u,
  );

  return { alto, cy: o.solto ? Math.min(pe - alto * 0.5, f.topo + livre * 0.5) : pe - alto / 2 };
}
export const fileiras = (alto: number) => Math.max(28, Math.min(92, Math.round(alto / 3.3 / 4) * 4));

/**
 * O MOTOR DA CENA VIVA: uma tela só, atrás do app. Cada quadro pede ao tema o chão, o lugar e o objeto do momento, tira o que
 * passaria por trás de texto e pinta tudo de uma vez. Trinta quadros por segundo no máximo; dorme com a aba escondida, atrás do
 * leitor e depois de um minuto e meio sem ninguém. `parado`: um quadro só, refeito quando algo muda.
 */
export function criarMotorDaCena(cv: HTMLCanvasElement, cena: CenaViva, o: { parado: boolean }) {
  const pincel = pincelWebGL(cv) ?? pincel2D(cv);
  if (!pincel) return null;
  const f = criarFolha();
  const raiz = document.documentElement;
  const casca = document.querySelector('.q-casca, .st-porta') ?? document.body;
  let pedido: Pedido | null = null;
  let momento: Momento | null = null;
  let vida = 0;
  /** Quanto do chão aparece: inteiro no lugar vivo, metade sob um desenho da tela, nada atrás de palavra, gráfico e legenda. */
  let firme = 0;
  let topo = 72;
  let sobOPalco: { chave: string; campo: Float32Array | null } = { chave: '', campo: null };
  let erguidos: Erguido[] = [];
  let desvio = { x: 0, y: 0, w: 0, h: 0 };
  let nasceu = false;
  /** Onde o lugar estava quando a tela mudou, enquanto a nova ainda carrega: o chão não sai do lugar. */
  let semTamanho: { x: number; y: number; w: number; h: number } | null = null;
  let alvo: Float32Array | null = null;
  let quadro = 0;
  let quadros = 0;
  let antes = 0;
  let mexeuEm = performance.now();
  let vivo = true;
  let gasto = 0;

  const pintarCores = () => {
    const c = coresDoCenario(raiz);
    pincel.cores([c.traco, c.destaque, c.raro]);
    f.claro = !raiz.classList.contains('dark');
    f.grao = gosto().tamanho;
    acordar();
  };
  const medirTela = () => {
    f.w = innerWidth;
    f.h = innerHeight;
    f.u = Math.max(0.62, Math.min(1.35, f.h / 760));
    f.topo = topo = 72;
    f.silencio = alvo = null;
    for (const x of erguidos) x.onde = x.pouso = '';
    f.vulto = null;
    pincel.medir(f.w, f.h, Math.min(2, devicePixelRatio || 1));
    acordar();
  };
  const calar = () => {
    const caixas = caixasDoQueSeLe(casca);
    /* o céu do lugar começa embaixo do que estiver escrito acima do meio dele */
    topo = 72;
    for (const c of caixas)
      if (Math.abs(c.x + c.w / 2 - f.lugar.x) < c.w / 2 + f.w * 0.1 && c.y + c.h < f.lugar.y - f.lugar.h * 0.2)
        topo = Math.max(topo, c.y + c.h + 10);
    alvo = campoDeSilencio(f.w, f.h, caixas);
    if (!f.silencio || f.silencio.length !== alvo.length || o.parado) f.silencio = alvo.slice();
  };

  /** Um desenho da tela (o livro, o jogo, a gravação) pisa no chão do tema; o resto do lugar recua. */
  const pousa = () => pedido?.cena.tipo === 'desenho' && !momento && !pedido.lugar.closest('.leitor');

  const trocar = () => {
    const novo = cenaPedida();
    if (novo === pedido) return;
    const velho = { ...f.lugar };
    pedido = novo;
    momento = aVivaCuida(novo) ? momentoDe(novo?.cena) : null;
    cv.dataset.momento = momento ?? (pousa() ? 'chao' : 'recuo');
    if ((momento || pousa()) && pedido && nasceu) {
      const r = pedido.lugar.getBoundingClientRect();
      /* a tela nova ainda não tem tamanho: a conta do desvio fica para o primeiro quadro em que ela tiver */
      if (!r.width) semTamanho = { ...velho };
      else desvio = {
        x: velho.x - r.left - r.width / 2,
        y: velho.y - r.top - r.height / 2,
        w: velho.w - r.width,
        h: velho.h - r.height,
      };
    }
    if (momento && momento !== 'som' && !erguidos.some((x) => x.momento === momento))
      erguidos.push({ momento, g: null, e: 0, vulto: null, onde: '', pouso: '' });
    quadros = 0;
    if (nasceu && !o.parado) f.troca = 1;
    mexeuEm = performance.now();
    acordar();
  };

  const situar = (dt: number) => {
    const r = (momento || pousa()) && pedido ? pedido.lugar.getBoundingClientRect() : null;
    if (r?.width) {
      if (semTamanho) {
        const v = semTamanho;
        semTamanho = null;
        desvio = { x: v.x - r.left - r.width / 2, y: v.y - r.top - r.height / 2, w: v.w - r.width, h: v.h - r.height };
      }
      const k = nasceu && !o.parado ? Math.exp(-dt * 4.2) : 0;
      desvio = { x: desvio.x * k, y: desvio.y * k, w: desvio.w * k, h: desvio.h * k };
      f.lugar.x = r.left + r.width / 2 + desvio.x;
      f.lugar.y = r.top + r.height / 2 + desvio.y;
      f.lugar.w = r.width + desvio.w;
      f.lugar.h = r.height + desvio.h;
      nasceu = true;
    } else if (!nasceu) Object.assign(f.lugar, { x: f.w / 2, y: f.h * 0.34, w: f.w, h: f.h * 0.4 });
    f.chao = f.lugar.y + f.lugar.h / 2 - mist(40, 60, liso(vida)) * f.u;
    f.topo += (topo - f.topo) * (o.parado || quadros < 3 ? 1 : 1 - Math.exp(-dt * 5));
  };

  const objetos = (dt: number) => {
    let maior = 0;
    const [forma_, desfaz] = cena.tempos ?? [1.7, 0.8];
    for (const x of erguidos) {
      const vai = x.momento === momento;
      const forma = x.g?.forma ?? 1;
      const { alto, cy } = medidaDoObjeto(f, cena, x.momento, forma);
      if (vai) {
        const linhas = fileiras(alto);
        const onde = `${linhas}`;
        if (x.onde !== onde) {
          x.onde = onde;
          void gravura(cena.objetos[x.momento], linhas)
            .then((g) => {
              if (x.onde !== onde) return;
              x.g = g;
              x.pouso = '';
              acordar();
            })
            .catch(() => undefined); /* sem o desenho o lugar continua inteiro */
        }
      }
      if (!x.g) continue;
      x.e = o.parado ? (vai ? 1 : 0) : Math.max(0, Math.min(1, x.e + (vai ? dt / forma_ : -dt / desfaz)));
      /* o vulto só vale parado no lugar, e é refeito se ele mudar de tamanho ou a página rolar */
      const pouso = [f.lugar.x, cy, alto].map((v) => Math.round(v / 6)).join();
      if (vai && vida === 1 && x.pouso !== pouso && quadros % 4 === 0) {
        x.pouso = pouso;
        x.vulto = vultoDe(f.w, f.h, x.g.pontos, f.lugar.x, cy, alto);
      }
      maior = Math.max(maior, x.e);
    }
    erguidos = erguidos.filter((x) => x.momento === momento || (x.e > 0 && x.g));
    f.ocupado = liso(maior);
    const dono = erguidos.find((x) => x.momento === momento && x.vulto);
    f.vulto = dono?.vulto ?? null;
    f.vultoForca = liso(dono?.e ?? 0);
    if (pousa()) {
      /* o desenho é do palco, por cima: o chão passa dos lados e na frente dele, nunca através */
      const meia = Math.min(f.lugar.w, f.lugar.h) * 0.27;
      const chave = [f.lugar.x, f.chao, meia].map((v) => Math.round(v / 6)).join();
      if (chave !== sobOPalco.chave)
        sobOPalco = {
          chave,
          campo: campoDeSilencio(f.w, f.h, [{ x: f.lugar.x - meia, y: 0, w: meia * 2, h: f.chao + 8 * f.u }], 2.4),
        };
      f.vulto = sobOPalco.campo;
      f.vultoForca = 1;
    }
  };

  const desenhar = (dt: number) => {
    const inicio = performance.now();
    f.troca = Math.max(0, f.troca - dt / 1.1);
    situar(dt);
    if (o.parado || quadros % 12 === 0) calar();
    quadros++;
    if (alvo && f.silencio) for (let i = 0; i < alvo.length; i++) f.silencio[i] += (alvo[i] - f.silencio[i]) * 0.16;
    vida = o.parado ? (momento ? 1 : 0) : Math.max(0, Math.min(1, vida + (momento ? dt / 0.9 : -dt / 0.7)));
    const nivel = momento ? (pedido?.nivel?.() ?? 0) : 0;
    f.som += (nivel - f.som) * (nivel > f.som ? 0.55 : 0.14);
    f.ecos.copyWithin(1, 0, ECOS - 1);
    f.ecos[0] = f.som;
    objetos(dt);
    f.comeca();
    const quanto = momento ? 1 : pousa() ? 0.6 : 0;
    firme = o.parado ? quanto : firme + Math.max(-dt / 0.6, Math.min(dt / 0.9, quanto - firme));
    f.forca = liso(firme);
    f.recorte = 1 - liso(vida);
    if (firme > 0.01) cena.chao(f);
    if (vida > 0.01) {
      f.forca = liso(vida);
      f.recorte = 0;
      cena.lugar(f);
    }
    f.forca = 1;
    for (const x of erguidos) {
      if (!x.g || x.e <= 0) continue;
      const { alto, cy } = medidaDoObjeto(f, cena, x.momento, x.g.forma);
      f.indo = x.momento === momento ? 1 : -1;
      erguer(f, cena, { g: x.g, e: x.e, cx: f.lugar.x, cy, alto });
    }
    pincel.pintar(f.lista, f.quantas);
    gasto = mist(gasto || performance.now() - inicio, performance.now() - inicio, 0.1);
    if (quadros % 30 === 1) Object.assign(cv.dataset, { ms: gasto.toFixed(2), pontos: String(f.quantas) });
  };

  const passo = (agora: number) => {
    quadro = 0;
    if (!vivo || document.hidden) return;
    if (o.parado) {
      desenhar(0);
      /* o texto da tela ainda pode estar chegando */
      if (quadros < 40) window.setTimeout(acordar, 120);
      return;
    }
    if (agora - antes >= QUADRO_MS) {
      const dt = Math.min(0.06, (agora - antes) / 1000);
      antes = agora;
      const quieto = agora - mexeuEm > REPOUSA_MS && f.som < 0.02 && !pedido?.nivel;
      if (quieto || document.querySelector('.leitor')) return void window.setTimeout(acordar, 1000);
      f.t += dt;
      f.olhar += (olhar - f.olhar) * 0.05;
      f.mao.forca += ((naCena ? 1 : 0) - f.mao.forca) * 0.12;
      desenhar(dt);
    }
    /* nada na tela: dorme até a próxima cena */
    if (momento || firme > 0 || erguidos.length || pousa()) acordar();
  };
  function acordar() {
    if (vivo) quadro ||= requestAnimationFrame(passo);
  }

  let olhar = 0;
  let naCena = false;
  const aoMexer = (e: Event) => {
    mexeuEm = performance.now();
    /* parado, um toque pode ter mudado a tela: confere de novo o que se lê */
    if (o.parado && (e.type === 'pointerdown' || e.type === 'keydown')) {
      quadros = 30;
      acordar();
    }
    if (e instanceof PointerEvent && e.pointerType === 'mouse') {
      olhar = ((e.clientX / innerWidth) * 2 - 1) * 1.9;
      f.mao.x = e.clientX;
      f.mao.y = e.clientY;
      naCena = !!momento && e.clientY > f.topo && e.clientY < f.chao;
    }
  };
  const aoVoltar = () => !document.hidden && acordar();
  const aoRolar = () => {
    quadros = o.parado ? 0 : quadros - (quadros % 12) + 8;
    aoMexer(new Event('scroll'));
    acordar();
  };
  let espera = 0;
  const aoRedimensionar = () => {
    clearTimeout(espera);
    espera = window.setTimeout(medirTela, 160);
  };
  const SINAIS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
  for (const s of SINAIS) addEventListener(s, aoMexer, { capture: true, passive: true });
  document.addEventListener('scroll', aoRolar, { capture: true, passive: true });
  document.addEventListener('visibilitychange', aoVoltar);
  addEventListener('resize', aoRedimensionar);
  const largar = [assinarCenas(trocar), aoMudarOTema(pintarCores), assinarGosto(pintarCores)];
  f.t = INSTANTE;
  medirTela();
  pintarCores();
  trocar();
  acordar();
  return {
    encerrar() {
      vivo = false;
      cancelAnimationFrame(quadro);
      clearTimeout(espera);
      for (const s of SINAIS) removeEventListener(s, aoMexer, { capture: true });
      document.removeEventListener('scroll', aoRolar, { capture: true });
      document.removeEventListener('visibilitychange', aoVoltar);
      removeEventListener('resize', aoRedimensionar);
      for (const l of largar) l();
      pincel.encerrar();
    },
  };
}

/** Um quadro parado do lugar, para o cartão do tema: a mesma cena, desenhada maior e encolhida. */
export function retrato(
  cv: HTMLCanvasElement,
  cena: CenaViva,
  c: { traco: string; destaque: string; raro: string },
  w: number,
  h: number,
  claro: boolean,
): void {
  const pincel = pincel2D(cv);
  if (!pincel || w < 8 || h < 8) return;
  const f = criarFolha();
  /* o cartão mostra o lugar como numa janela pequena: bolinha grossa o bastante para se ver, e o chão no pé */
  const k = 330 / h;
  Object.assign(f, { w: w * k, h: h * k, u: 0.78, t: INSTANTE, topo: 0, claro, grao: 1.5 });
  Object.assign(f.lugar, { x: f.w / 2, y: f.h * 0.42, w: f.w, h: f.h * 0.84 });
  f.chao = f.h * 0.78;
  pincel.medir(f.w, f.h, Math.min(2, devicePixelRatio || 1) / k);
  pincel.cores([c.traco, c.destaque, c.raro]);
  f.comeca();
  cena.chao(f);
  cena.lugar(f);
  pincel.pintar(f.lista, f.quantas);
}
