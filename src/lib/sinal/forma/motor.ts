import { corDeVerdade } from '../../../core/sinal/desenhosNaHora';
import { OPCOES_DO_JEITO } from '../../../core/sinal/jeitoDoTema';
import { assinarCenas, assinarReacoes, cenaPedida, type Pedido } from '../cenas';
import { aoMudarOTema, coresDoCenario } from '../coresDoTema';
import { desenho } from '../desenhos';
import { assinarGosto, gosto, jeitoAgora } from '../gosto';
import { type Alvo, alvoDe, medidaDoAlvo } from './alvo';
import { juntar, type Nuvem, nuvemDaEscrita, nuvemDaGravura, nuvemDoGrafico } from './nuvem';
import { criarPincel, type Rgb } from './pincel';
import { formaDoTema, type Parte } from './sombra';
import { numeroDoRepouso } from './temas';

/** Sem ninguém mexendo e sem som, a cena para (e para de gastar). */
const REPOUSA_MS = 90_000;
/** O instante do quadro parado: um em que toda forma está bem aberta. */
export const INSTANTE = 14;
const GESTO_S = 1.15;
const GESTO = { errou: 5, balancou: 6 } as const;
const hex = (c: string): Rgb => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as unknown as Rgb;
export const claroOuNao = (c: string): boolean => {
  const [r, g, b] = hex(c);
  return r * 0.3 + g * 0.59 + b * 0.11 > 0.5;
};
/** A palavra é desenhada com a letra do tema, e a mais nova fica pronta antes de ser pontilhada. */
async function letraDoTema(texto: string): Promise<[familia: string, peso: string]> {
  const s = getComputedStyle(document.documentElement);
  const familia = s.getPropertyValue('--font-display-val').trim() || 'Geist, sans-serif';
  const peso = s.getPropertyValue('--s-peso').trim() || '600';
  await Promise.race([
    document.fonts?.load(`${peso} 80px ${familia}`, texto).catch(() => undefined),
    new Promise((r) => setTimeout(r, 1200)),
  ]);
  return [familia, peso];
}

interface EmCena {
  chave: string;
  alvo: Alvo;
  parte: Parte;
  nuvem: Nuvem | null;
}

/**
 * O MOTOR DOS TEMAS EM FORMA (openspec `temas-em-forma`): um canvas só, atrás do app, e os mesmos grãos do começo ao fim. A tela pede
 * uma cena (`cenas.ts`), `alvo.ts` a traduz para o tema, e a placa de vídeo leva cada grão da forma de agora até a próxima. Sem cena,
 * com a aba escondida ou depois de um minuto e meio sem ninguém, nada é desenhado. `null` = sem WebGL 2.
 */
export function criarMotorEmForma(cv: HTMLCanvasElement, o: { parado: boolean; leve: boolean }) {
  const pequeno = matchMedia('(max-width: 760px)').matches;
  const graos = o.leve ? 36_000 : pequeno ? 60_000 : 130_000;
  const pincel = criarPincel(cv, graos);
  if (!pincel) return null;
  const raiz = document.documentElement;
  const QUADRO_MS = o.leve ? 1000 / 30 - 3 : 0;

  let pedido: Pedido | null = null;
  let de: EmCena | null = null;
  let para: EmCena | null = null;
  /** O que a tela quer agora e ainda não está a caminho. */
  let quer: { chave: string; vez: number } | null = null;
  let vez = 0;
  let e = 1;
  let duracao = 1.6;
  let forca = 0;
  let voz = 0;
  let gesto = 0;
  let qual = 0;
  let t = INSTANTE;
  let desvio = { x: 0, y: 0, escala: 0, mw: 0, mh: 0 };
  let ultima: { x: number; y: number; escala: number; mw: number; mh: number } | null = null;
  let cores: [Rgb, Rgb, Rgb] = [
    [1, 1, 1],
    [1, 0.4, 0.2],
    [0.6, 0.6, 1],
  ];
  let alvoDasCores = cores;
  let claro = false;
  let ponteiro = { x: -999, y: -999, z: 0, forca: 0 };
  let quadro = 0;
  let antes = 0;
  let mexeuEm = performance.now();
  let vivo = true;
  let parados = 0;
  /** O lugar pedido ainda não tem tamanho (a tela está chegando): pergunta de novo a cada quadro. */
  let semTamanho = false;
  const proporcao = (r: DOMRect) => Math.round((r.width / Math.max(1, r.height)) * 5) / 5;

  const pintarCores = () => {
    const c = coresDoCenario(pedido?.lugar.closest('.leitor') ? pedido.lugar : raiz);
    const alvo = para?.alvo;
    const propria = alvo?.tipo === 'gravura' ? corDeVerdade(alvo.nome) : undefined;
    alvoDasCores = [hex(c.traco), hex(propria ?? c.destaque), hex(c.raro)];
    claro = claroOuNao(c.fundo);
    if (!ultima || o.parado) cores = alvoDasCores;
    acordar();
  };

  const montar = async (alvo: Alvo, r: number): Promise<Nuvem | null> => {
    if (alvo.tipo === 'forma') return null;
    if (alvo.tipo === 'gravura') {
      const c = await desenho(alvo.nome);
      const x = c.getContext('2d', { willReadFrequently: true });
      return x && nuvemDaGravura(x.getImageData(0, 0, c.width, c.height).data, c.width, graos);
    }
    if (alvo.tipo === 'escrita') return nuvemDaEscrita(alvo, ...(await letraDoTema(alvo.linhas.join(' '))), graos);
    const g = nuvemDoGrafico(alvo.cena, r, graos);
    if (alvo.cena.tipo !== 'medida') return g;
    const escrita = { linhas: [alvo.cena.texto], destaque: [false], borrao: 0 };
    const n = nuvemDaEscrita(escrita, ...(await letraDoTema(alvo.cena.texto)), graos);
    return juntar(g, n, Math.min(0.5, 0.42 / n.my));
  };

  /** Lê o que a tela pede e, se for outra coisa, põe a caminho. */
  const conferir = () => {
    pedido = cenaPedida();
    acordar();
    if (!pedido) return void (quer = null);
    const caixa = pedido.lugar.getBoundingClientRect();
    semTamanho = caixa.width < 8 || caixa.height < 8;
    if (semTamanho) return;
    const tema = raiz.dataset.theme ?? 'sinal';
    const alvo = alvoDe(pedido.cena, tema);
    const r = alvo.tipo === 'grafico' ? proporcao(caixa) : 1;
    const letra =
      alvo.tipo === 'escrita' || (alvo.tipo === 'grafico' && alvo.cena.tipo === 'medida')
        ? tema + (raiz.dataset.fonte ?? '')
        : '';
    const chave = JSON.stringify([{ ...alvo, lado: 0 }, r, letra]);
    /* a mesma forma, em outro lugar (a conversa mudou de lado): ela anda até lá, sem se desfazer */
    if (chave === (quer?.chave ?? para?.chave)) {
      if (para && !quer) para.alvo = alvo;
      return;
    }
    const eu = { chave, vez: ++vez };
    quer = eu;
    const ms = pedido.ms ?? 1300;
    void Promise.all([montar(alvo, r), alvo.tipo === 'forma' ? formaDoTema(alvo.tema) : null])
      .then(([nuvem, corpo]) => {
        if (!vivo || eu !== quer) return;
        proximo = { chave, alvo, nuvem, corpo, ms };
        acordar();
      })
      .catch(() => eu === quer && (quer = null)); /* a folha não abriu: fica o que estava */
  };
  let proximo: { chave: string; alvo: Alvo; nuvem: Nuvem | null; corpo: string | null; ms: number } | null = null;

  /** Começa a viagem para o que ficou pronto. Só uma por vez: a de antes corre para acabar. */
  const partir = () => {
    if (!proximo) return;
    const { chave, alvo, nuvem, corpo, ms } = proximo;
    proximo = quer = null;
    let parte: Parte;
    if (nuvem) {
      const livre = para?.parte.chave === '0' ? 1 : 0;
      pincel.guardar(livre, nuvem.pontos);
      parte = { chave: livre ? '1' : '0', corpo: null };
    } else parte = { chave: alvo.tipo === 'forma' ? alvo.tema : 'sinal', corpo: corpo ?? '' };
    const nova: EmCena = { chave, alvo, nuvem, parte };
    de = para && forca > 0.02 && !o.parado ? para : nova;
    para = nova;
    e = de === nova ? 1 : 0;
    duracao = Math.max(0.55, Math.min(2, (ms / 1000) * 1.3));
    if (!pincel.usar(de.parte, para.parte)) {
      de = nova;
      e = 1;
      if (!pincel.usar(nova.parte, nova.parte)) para = de = null;
    }
    cv.dataset.cena = alvo.tipo === 'gravura' ? alvo.nome : alvo.tipo === 'forma' ? `forma:${alvo.tema}` : alvo.tipo;
    pintarCores();
  };

  const desenhar = (dt: number) => {
    if (proximo && (e === 1 || o.parado)) partir();
    if (!para || !de) return;
    const r = pedido?.lugar.getBoundingClientRect();
    const naTela = !!r && r.width >= 8 && r.height >= 8 && r.bottom > 0 && r.top < innerHeight;
    if (r && naTela) {
      const m = medidaDoAlvo(para.alvo, r, para.nuvem);
      const chave = [pedido?.lugar === lugarDeAntes, para.chave, para.alvo.lado].join();
      /* trocou o lugar ou o que está nele: parte de onde estava. A página rolou: vai junto, sem atraso */
      if (ultima && chave !== medidaDe && !o.parado && forca > 0.02)
        desvio = {
          x: ultima.x - m.x,
          y: ultima.y - m.y,
          escala: ultima.escala - m.escala,
          mw: ultima.mw - m.mw,
          mh: ultima.mh - m.mh,
        };
      medidaDe = [true, para.chave, para.alvo.lado].join();
      lugarDeAntes = pedido?.lugar ?? null;
      const k = o.parado ? 0 : Math.exp(-dt * 5.2);
      for (const c of ['x', 'y', 'escala', 'mw', 'mh'] as const) desvio[c] *= k;
      ultima = {
        x: m.x + desvio.x,
        y: m.y + desvio.y,
        escala: m.escala + desvio.escala,
        mw: m.mw + desvio.mw,
        mh: m.mh + desvio.mh,
      };
    }
    if (!ultima) return;
    const ha = naTela ? 1 : 0;
    forca = o.parado ? ha : forca + Math.max(-dt / 0.35, Math.min(dt / 0.5, ha - forca));
    if (e < 1) {
      e = Math.min(1, e + dt / (proximo || quer ? duracao * 0.45 : duracao));
      if (e === 1) {
        de = para;
        pincel.usar(para.parte, para.parte);
      }
    }
    if (gesto > 0) gesto = gesto + dt / GESTO_S >= 1 ? 0 : gesto + dt / GESTO_S;
    const nivel = pedido?.nivel?.() ?? 0;
    voz += (nivel - voz) * Math.min(1, dt * (nivel > voz ? 14 : 4));
    const kc = o.parado ? 1 : Math.min(1, dt * 3.4);
    cores = cores.map((c, i) => c.map((v, j) => v + (alvoDasCores[i][j] - v) * kc)) as unknown as typeof cores;
    ponteiro.forca += ((o.parado ? 0 : ponteiro.z) - ponteiro.forca) * Math.min(1, dt * 5);
    const { transformacao } = jeitoAgora();
    pincel.pintar({
      w: innerWidth,
      h: innerHeight,
      dpr: Math.min(o.leve ? 1.25 : 2, devicePixelRatio || 1),
      t,
      e,
      voz,
      claro,
      gesto,
      qual,
      forca,
      viagem: Math.max(0, OPCOES_DO_JEITO.transformacao.indexOf(transformacao)),
      repouso: numeroDoRepouso(raiz.dataset.theme),
      cores,
      ...ultima,
      mao: [ponteiro.x, ponteiro.y, ponteiro.forca],
      grao: gosto().tamanho,
      vivas: [viva('0'), viva('1')],
      quantos: graos,
    });
  };
  let medidaDe = '';
  let lugarDeAntes: HTMLElement | null = null;
  /** Gráfico não respira nem solta grão: as marcas em volta dele são da página. */
  const viva = (chave: '0' | '1') =>
    [de, para].some((c) => c?.parte.chave === chave && c.alvo.tipo === 'grafico') ? 0 : 1;

  const passo = (agora: number) => {
    quadro = 0;
    if (!vivo || document.hidden) return;
    if (agora - antes >= QUADRO_MS) {
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      if (!o.parado) t += dt * Math.max(0.35, gosto().fluidez);
      /* o lugar pode ganhar tamanho depois de pedido, e o gráfico muda de forma com a janela */
      if (pedido && (semTamanho || !para || para.alvo.tipo === 'grafico') && !proximo) conferir();
      desenhar(dt);
    }
    if (o.parado) {
      if (++parados < 24) acordar();
      return;
    }
    if (!pedido && forca <= 0) return void pincel.limpar();
    if (agora - mexeuEm > REPOUSA_MS && !pedido?.nivel && e === 1) return;
    acordar();
  };
  function acordar() {
    if (vivo) quadro ||= requestAnimationFrame(passo);
  }

  const aoMexer = (ev: Event) => {
    mexeuEm = performance.now();
    parados = 0;
    if (ev instanceof PointerEvent && ev.pointerType === 'mouse') {
      /* apertar no lugar da cena junta os grãos; passar por cima os afasta */
      const aperta = ev.buttons === 1 && !!(ev.target as Element | null)?.closest?.('[data-cena-sinal]');
      ponteiro = { ...ponteiro, x: ev.clientX, y: ev.clientY, z: aperta ? -1.6 : 1 };
    }
    acordar();
  };
  const aoSair = () => void (ponteiro.z = 0);
  const aoVoltar = () => {
    if (document.hidden) return;
    mexeuEm = antes = performance.now();
    acordar();
  };
  const SINAIS = ['pointermove', 'pointerdown', 'pointerup', 'keydown', 'wheel', 'touchmove', 'scroll'] as const;
  for (const s of SINAIS) addEventListener(s, aoMexer, { capture: true, passive: true });
  document.addEventListener('pointerleave', aoSair);
  document.addEventListener('visibilitychange', aoVoltar);
  addEventListener('resize', aoMexer);
  const tentar = () => {
    parados = 0;
    mexeuEm = performance.now();
    conferir();
    pintarCores();
  };
  const largar = [
    assinarCenas(tentar),
    aoMudarOTema(tentar),
    assinarGosto(tentar),
    assinarReacoes((r) => {
      if (o.parado || !para) return;
      qual = r === 'lembrou' ? OPCOES_DO_JEITO.resposta.indexOf(jeitoAgora().resposta) + 1 : GESTO[r];
      gesto = 0.001;
      acordar();
    }),
  ];
  antes = performance.now();
  tentar();

  return {
    encerrar() {
      vivo = false;
      cancelAnimationFrame(quadro);
      for (const s of SINAIS) removeEventListener(s, aoMexer, { capture: true });
      document.removeEventListener('pointerleave', aoSair);
      document.removeEventListener('visibilitychange', aoVoltar);
      removeEventListener('resize', aoMexer);
      for (const l of largar) l();
      pincel.encerrar();
    },
  };
}
