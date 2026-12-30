import { corDeVerdade } from '../../core/sinal/desenhosNaHora';
import { type OpcaoDe, OPCOES_DO_JEITO } from '../../core/sinal/jeitoDoTema';
import type { TemaDoMotor } from '../historia/motor/motor';
import {
  assinarCenas,
  assinarReacoes,
  type CenaDoSinal,
  cenaPedida as cenaDaTela,
  type ObjetoDoSinal,
  type Pedido,
} from './cenas';
import { aVivaCuida, temCenaViva } from './cenaViva/daVez';
import type { CoresDoSinal } from './coresDoTema';
import { desenho } from './desenhos';
import { assinarGosto, gosto, jeitoAgora, materiaPara } from './gosto';
import { acrescentarFormas, type Estado } from './palco/formas';
import { criarMotorDoSinal } from './palco/motor';

/** O centro e o tamanho de um lugar, em fração da janela. */
interface Lugar {
  x: number;
  y: number;
  w: number;
  h: number;
}
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
const luminancia = (c: string) => {
  const [r, g, b] = hex(c).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Uma camada só: o que o lugar do tema mostra (`cenaViva/`), o palco não desenha por cima. */
const cenaPedida = (): Pedido | null => {
  const p = cenaDaTela();
  return aVivaCuida(p) ? null : p;
};
/** Quanto tempo o palco vazio espera a poeira baixar antes de parar de gastar a placa de vídeo. */
const ADORMECE_MS = 1600;
/** Quanto tempo sem ninguém mexer até o palco desenhar a metade dos quadros. */
const ACALMA_MS = 20_000;
/** Quanto tempo sem ninguém mexer (e sem som) até a cena ir parando e o palco dormir com ela na tela. */
const REPOUSA_MS = 90_000;
/** Abaixo disto a troca é resposta (a palavra que acabou de ser dita): vai direta, sem o jeito do tema. */
const CURTA_DEMAIS_MS = 900;
/** Quem passa por um meio (o chão, a onda) precisa de um pouco mais de tempo; a palavra escrita não espera por ninguém. */
const VAGAR: Partial<Record<OpcaoDe<'transformacao'>, number>> = {
  redemoinho: 1.12,
  desmorona: 1.25,
  explosao: 1.12,
  onda: 1.2,
};

/**
 * O PALCO DO APP: um canvas só, do tamanho da janela, atrás de todas as telas. Lê a cena pedida (`cenas.ts`), monta o estado
 * no lugar que a tela reservou e deixa o motor levar as partículas até lá. Sem cena na tela (ou com o lugar rolado para fora)
 * ele DORME: nenhum quadro é desenhado. `null` = sem WebGL 2.
 */
export async function criarPalcoDoApp(
  canvas: HTMLCanvasElement,
  o: { cores: (lugar?: Element) => CoresDoSinal; parado: boolean; leve?: boolean },
) {
  const THREE = (await import('../historia/motor/tres')) as unknown as typeof import('three');
  const tema: TemaDoMotor & { fonte: string } = {
    claro: false,
    c: ['#000000', '#ffffff', '#ff6633'],
    hex,
    ...materiaPara(undefined, gosto()),
    fonte: 'Geist',
  };
  /** `lugar`: a cena pode estar num canto com cores próprias (o leitor no escuro com o app no claro). */
  let corDaCena: string | undefined;
  const pintar = (lugar?: Element) => {
    const c = o.cores(lugar);
    tema.c = [c.fundo, c.traco, corDaCena ?? c.destaque];
    tema.claro = luminancia(c.fundo) > 0.35;
    Object.assign(tema, materiaPara(document.documentElement.dataset.theme, gosto()));
    /* No tema com lugar próprio a matéria já está no cenário: palavra e gráfico são de grão miúdo, que se lê. Quem escolheu um
       grão em "Monte o seu" fica com o dele. */
    if (temCenaViva(document.documentElement.dataset.theme) && !gosto().pecas.grao) {
      tema.mat = 0;
      tema.esc = 0.86 * gosto().tamanho;
    }
    /* bolinha rala mistura com o papel, e vermelho vira rosa: a mancha de cor tem grão mais cheio */
    if (corDaCena) tema.esc *= 1.7;
  };
  pintar();
  /* A palavra em partículas é desenhada com a letra do app: esperar por ela evita uma palavra na letra de reserva. */
  await Promise.race([
    document.fonts?.load('600 80px Geist').catch(() => undefined),
    new Promise((r) => setTimeout(r, 1500)),
  ]);
  const base = criarMotorDoSinal(THREE, canvas, tema, { parado: o.parado, leve: o.leve });
  if (!base) return null;
  const S = acrescentarFormas(base, THREE, tema);
  /* O toque que gira um objeto só vale no lugar da cena: no resto da tela a pessoa está lendo e tocando em botões. */
  const aoTocar = (e: PointerEvent) => {
    S.fundo = (e.target as Element | null)?.closest?.('[data-cena-sinal]') ? '[data-nunca]' : '*';
  };
  window.addEventListener('pointerdown', aoTocar, true);
  /* Sem ninguém mexendo, o palco desenha a metade dos quadros. Voltou a mexer (ou a cena trocou), volta ao ritmo cheio. */
  let mexeuEm = performance.now();
  const aoMexer = () => {
    mexeuEm = performance.now();
    if (S.repousa) {
      S.repousa = false;
      acordar();
    }
  };
  const SINAIS_DE_GENTE = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
  for (const s of SINAIS_DE_GENTE) window.addEventListener(s, aoMexer, { capture: true, passive: true });

  let pedido: Pedido | null = null;
  /** O lugar com que a cena atual foi montada; `null` = ainda sem tamanho (a tela está chegando). */
  let lugar: Lugar | null = null;
  /** A forma deste pedido já está a caminho. Antes disso (a gravura ainda abrindo) a anterior fica onde estava. */
  let montada = false;
  let semCenaDesde = 0;
  let medida = '';
  let quadrosParado = 0;
  let quadrosFora = 0;
  /** A medida de agora, reusada a cada quadro. */
  const agora: Lugar = { x: 0, y: 0, w: 0, h: 0 };

  /** Menor que isto, um desenho é um borrão encostado no título (celular baixo com aviso no alto): melhor nenhum. */
  const MENOR_DESENHO = 56;
  const ehFigura = () => /^(objeto|desenho|texto)$/.test(pedido?.cena.tipo ?? '');
  /** O centro e o tamanho do lugar, em fração da janela (vale com qualquer zoom do texto). */
  const medir = (el: HTMLElement, m: Lugar): Lugar => {
    const r = el.getBoundingClientRect();
    m.x = (r.left + r.width / 2) / innerWidth;
    m.y = (r.top + r.height / 2) / innerHeight;
    m.w = r.width / innerWidth;
    m.h = r.height < MENOR_DESENHO && ehFigura() ? 0 : r.height / innerHeight;
    return m;
  };

  /** Um objeto do app: a gravura grande dele, deitada no volume. */
  const objeto = async (nome: ObjetoDoSinal, y: number, s: number) =>
    S.volume(await desenho(`objeto:${nome}`), { y, s: s * 1.02, id: `objeto:${nome}` });

  const montar = async (cena: CenaDoSinal, m: { y: number; w: number; h: number }): Promise<Estado | null> => {
    const y = S.VH * (0.5 - m.y);
    /* Com tamanho 1, o objeto ocupa até 0,52 da altura da janela e, se for largo, 0,65 dela na largura; a folga é para girar. */
    const s = Math.min(m.h / 0.56, (m.w * S.VW) / S.VH / 0.72);
    switch (cena.tipo) {
      case 'onda':
        return S.wave({
          y: y - S.VH * m.h * 0.1,
          z0: S.phone ? 0 : 0.4,
          z1: -8,
          amp: S.phone ? 0.42 : 0.62,
          rise: S.phone ? 0.16 : 0.22,
          hot: 0.02,
          env: 1.5,
        });
      case 'som':
        return S.line({ y, amp: 1.05, th: 0.05, hot: 0.06, x0: -m.w / 2, x1: m.w / 2 });
      case 'duo': {
        const o = cena.objeto;
        const e =
          o &&
          S.meio(o.lado, await desenho(o.nome), {
            y,
            w: S.VW * m.w,
            meu: cena.meu,
            s: Math.min(s, (m.w * S.VW) / S.VH / 1.3),
            id: o.nome,
          });
        if (e) return e;
        return S.duo(cena.quem, { y, w: S.VW * m.w, meu: cena.meu });
      }
      case 'objeto': {
        const e = await objeto(cena.nome, y, s);
        return e && { ...e, lim: 0.4, vai: 1, auto: 0.45 };
      }
      case 'desenho': {
        const e = S.volume(await desenho(cena.nome), { y, s, id: cena.nome });
        return e && { ...e, lim: 0.42, vai: 1, auto: 0.5 };
      }
      case 'texto': {
        const palavras = cena.texto.split(' ');
        const e = S.text(cena.texto, {
          y,
          w: m.w * 0.94,
          h: m.h * 0.82,
          hot: cena.destaque ? 1 : 0,
          ...(cena.duasCores && palavras.length > 1
            ? { lines: [[[palavras.slice(0, -1).join(' '), 0]], [[palavras.at(-1) as string, 1]]] }
            : {}),
        });
        return cena.borrao ? S.borra(e, cena.borrao * 0.16) : e;
      }
      case 'mapa':
        return S.mapa(cena.pontos, { y, h: S.VH * m.h, w: m.w });
      case 'colunas':
        return S.colunas(cena.valores, {
          y: y - (S.VH * m.h) / 2,
          h: S.VH * m.h,
          w: m.w,
          sel: cena.sel,
          meta: cena.meta,
        });
      case 'memoria':
        return S.memoria(cena, {
          x0: (-S.VW * m.w) / 2,
          x1: (S.VW * m.w) / 2,
          y: y - (S.VH * m.h) / 2,
          h: S.VH * m.h,
        });
      case 'medida':
        return S.medida(Math.max(0, Math.min(1, cena.fracao)), cena.texto, { y, r: S.VH * Math.min(m.h * 0.42, 0.19) });
      case 'forma':
        return S.forma(cena.nome, { y, r: S.VH * m.h * 0.4 });
      case 'movimento': {
        const e = cena.objeto
          ? await objeto(cena.objeto, y, s)
          : S.forma(cena.forma ?? 'helice', { y, r: S.VH * m.h * 0.34 });
        return e && S.com(e, ...cena.movimento);
      }
    }
  };

  const mostrar = (ms: number) => {
    aoMexer();
    const antes = pedido;
    pedido = cenaPedida();
    /* "red" é vermelho em qualquer tema: a cena de uma cor traz a dela, e a próxima devolve a do tema */
    const nova = pedido?.cena;
    const nome = nova?.tipo === 'desenho' ? nova.nome : nova?.tipo === 'duo' ? nova.objeto?.nome : undefined;
    const cor = nome ? corDeVerdade(nome) : undefined;
    const trocouACor = cor !== corDaCena;
    corDaCena = cor;
    if (pedido && (trocouACor || pedido.lugar !== antes?.lugar)) pintar(pedido.lugar);
    quadrosParado = 0;
    if (!pedido) {
      semCenaDesde = performance.now();
      S.dorme = false; /* com menos movimento o palco já dormia: acorda para apagar a cena que saiu */
      S.dim(0);
      return;
    }
    semCenaDesde = 0;
    S.dorme = false;
    const m = medir(pedido.lugar, { x: 0, y: 0, w: 0, h: 0 });
    lugar = null;
    montada = false;
    if (!m.w || !m.h) return void S.dim(0); /* o lugar está escondido (a tela de baixo): nada a desenhar */
    lugar = m;
    const { cena } = pedido;
    const comSom = cena.tipo === 'som' || (cena.tipo === 'duo' && !cena.objeto);
    /* Gráfico fica parado e de frente: as marcas e os números em volta dele são da página. */
    const grafico = cena.tipo === 'colunas' || cena.tipo === 'mapa' || cena.tipo === 'memoria';
    const arrasta = cena.tipo === 'memoria' && antes?.cena.tipo === 'memoria' && antes.lugar === pedido.lugar;
    S.dim(1);
    const eu = pedido;
    void montar(cena, m)
      .then((e) => {
        /* Entre pedir e montar a pessoa pode ter mudado de tela: vale a última. */
        if (!e || eu !== pedido) return;
        S.firme = !comSom && cena.tipo !== 'onda';
        S.viva = comSom;
        S.fino = cena.tipo === 'texto' ? 0.62 : 1;
        S.level = 0.35;
        S.par = grafico ? 0 : 1;
        S.agita = !grafico;
        montada = true;
        if (arrasta) return S.troca(e);
        /* A onda que acompanha a voz não rodopia: quem fala precisa ver o som chegar. */
        const vale = ms >= CURTA_DEMAIS_MS && !comSom && antes?.cena.tipo !== 'som';
        const { transformacao } = jeitoAgora();
        S.go(e, vale && cena.tipo !== 'texto' ? ms * (VAGAR[transformacao] ?? 1) : ms, {
          modo: vale ? OPCOES_DO_JEITO.transformacao.indexOf(transformacao) : 0,
          rx: 0.02,
          off: [cena.tipo === 'onda' ? 0 : (m.x - 0.5) * S.VW, 0],
          /* A primeira cena nasce do silêncio: uma linha reta, no lugar dela. */
          de: S.B
            ? undefined
            : temCenaViva(document.documentElement.dataset.theme)
              ? S.dust(-S.VH * 0.44) /* ali há um lugar: a palavra sobe do chão dele */
              : S.line({ y: S.VH * (0.5 - m.y), amp: 0, th: 0.012, hot: 0 }),
        });
      })
      .catch(() => S.dim(0)); /* a folha não abriu: a tela segue sem o desenho */
  };
  const parar = assinarCenas(() => {
    const nova = cenaPedida();
    if (nova !== pedido) mostrar(nova?.ms ?? 1300);
  });

  const pararGosto = assinarGosto(() => {
    pintar(pedido?.lugar);
    acordar();
  });
  const pararReacoes = assinarReacoes((r) => {
    if (!pedido || o.parado || S.dorme) return;
    if (r === 'errou') {
      /* A palavra desmorona: caiu da memória. A próxima carta monta a cena dela por cima. */
      S.go(S.dust(-S.VH * 0.44), 900);
      S.push(0, -5);
    } else if (r === 'balancou') S.push(2.6, 0, 0);
    else S.push(0, 3.2, 2);
  });

  S.run(() => {
    if (!pedido) {
      if (semCenaDesde && performance.now() - semCenaDesde > ADORMECE_MS) S.dorme = true;
      return;
    }
    const m = medir(pedido.lugar, agora);
    /* O lugar ganhou tamanho (ou mudou bem) depois de a cena ser pedida: monta de novo, na medida certa. */
    if (!lugar || Math.abs(m.h - lugar.h) > 0.04 || Math.abs(m.w - lugar.w) > 0.06) {
      if (m.w && m.h) mostrar(lugar ? 700 : 1300);
      else if (lugar) {
        lugar = null;
        S.dim(0);
      }
      return;
    }
    /* Rolou para fora: some e descansa. O observador abaixo acorda. */
    const fora = m.y + m.h / 2 < 0 || m.y - m.h / 2 > 1;
    /* A cena anda com a página: o lugar rolou, as partículas vão junto. */
    const dx = pedido.cena.tipo === 'onda' ? 0 : (m.x - 0.5) * S.VW;
    if (montada) S.off(dx, (lugar.y - m.y) * S.VH);
    /* Dorme só depois de desenhar a saída: um salto (o foco no fim do formulário) deixava a cena parada sobre o texto. */
    if (!fora) quadrosFora = 0;
    else if (++quadrosFora > 24) {
      S.dorme = true;
      return;
    }
    const quieta = pedido.nivel ? 0 : performance.now() - mexeuEm;
    S.calma = quieta > ACALMA_MS;
    S.repousa = quieta > REPOUSA_MS;
    S.vozT = pedido.nivel?.() ?? 0;
    S.audio(!!pedido.nivel);
    /* Menos movimento: a cena assenta em poucos quadros e o palco dorme com ela à vista. */
    if (o.parado && !pedido.nivel && ++quadrosParado > 12) S.dorme = true;
  });
  function acordar() {
    if (!pedido) return;
    if (o.parado) quadrosParado = 0;
    quadrosFora = 0;
    S.dorme = false;
  }
  const aoRolar = () => acordar();
  document.addEventListener('scroll', aoRolar, { capture: true, passive: true });

  let espera = 0;
  const aoRedimensionar = () => {
    window.clearTimeout(espera);
    espera = window.setTimeout(() => {
      const nova = `${innerWidth}x${innerHeight}`;
      if (nova === medida) return;
      medida = nova;
      S.size();
      if (pedido) mostrar(600);
    }, 220);
  };
  medida = `${innerWidth}x${innerHeight}`;
  window.addEventListener('resize', aoRedimensionar);
  mostrar(1500);

  return {
    /** O tema do app mudou. */
    pintar() {
      pintar(pedido?.lugar);
      /* o tema novo pode ter (ou não ter) lugar próprio: quem desenha esta cena pode ter mudado */
      if (cenaPedida() !== pedido) mostrar(700);
      acordar();
    },
    encerrar() {
      parar();
      pararReacoes();
      pararGosto();
      window.clearTimeout(espera);
      window.removeEventListener('resize', aoRedimensionar);
      window.removeEventListener('pointerdown', aoTocar, true);
      for (const s of SINAIS_DE_GENTE) window.removeEventListener(s, aoMexer, { capture: true });
      document.removeEventListener('scroll', aoRolar, { capture: true });
      S.encerra();
    },
  };
}
