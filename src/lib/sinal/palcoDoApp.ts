import { criarMotor, type TemaDoMotor } from '../historia/motor/motor';
import { assinarCenas, type CenaDoSinal, cenaPedida, type Pedido } from './cenas';
import type { CoresDoSinal } from './coresDoTema';
import { acrescentarFormas, type Estado } from './palco/formas';

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
const luminancia = (c: string) => {
  const [r, g, b] = hex(c).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Quanto tempo o palco vazio espera a poeira baixar antes de parar de gastar a placa de vídeo. */
const ADORMECE_MS = 1600;

/**
 * O PALCO DO APP: um canvas só, do tamanho da janela, atrás de todas as telas. Lê a cena pedida (`cenas.ts`), monta o estado
 * no lugar que a tela reservou e deixa o motor levar as partículas até lá. Sem cena na tela (ou com o lugar rolado para fora)
 * ele DORME: nenhum quadro é desenhado. `null` = sem WebGL 2.
 */
export async function criarPalcoDoApp(canvas: HTMLCanvasElement, o: { cores: () => CoresDoSinal; parado: boolean }) {
  const THREE = await import('three');
  const tema: TemaDoMotor & { fonte: string } = {
    claro: false,
    c: ['#000000', '#ffffff', '#ff6633'],
    hex,
    mat: 0,
    esc: 1,
    st: { flu: 1 },
    fis: { k: 38, c: 7.2, w: 0.22, f: 3.2, g: 0, t: 0, u: 0 },
    fonte: 'Geist',
  };
  const pintar = () => {
    const c = o.cores();
    tema.c = [c.fundo, c.traco, c.destaque];
    tema.claro = luminancia(c.fundo) > 0.35;
  };
  pintar();
  /* A palavra em partículas é desenhada com a letra do app: esperar por ela evita uma palavra na letra de reserva. */
  await Promise.race([
    document.fonts?.load('600 80px Geist').catch(() => undefined),
    new Promise((r) => setTimeout(r, 1500)),
  ]);
  const base = criarMotor(THREE, canvas, tema, { parado: o.parado });
  if (!base) return null;
  const S = acrescentarFormas(base, THREE, tema);
  S.forca = 0.2;
  S.par = 1;
  S.solta1 = false;
  /* O toque que gira um objeto só vale no lugar da cena: no resto da tela a pessoa está lendo e tocando em botões. */
  const aoTocar = (e: PointerEvent) => {
    S.fundo = (e.target as Element | null)?.closest?.('[data-cena-sinal]') ? '[data-nunca]' : '*';
  };
  window.addEventListener('pointerdown', aoTocar, true);

  let pedido: Pedido | null = null;
  let lugar = { x: 0.5, y: 0.3 };
  let semCenaDesde = 0;
  let medida = '';
  let quadrosParado = 0;
  const faixas = new Float32Array(24);

  /** O centro e o tamanho do lugar, em fração da janela (vale com qualquer zoom do texto). */
  const medir = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return {
      x: (r.left + r.width / 2) / innerWidth,
      y: (r.top + r.height / 2) / innerHeight,
      w: r.width / innerWidth,
      h: r.height / innerHeight,
    };
  };

  const montar = (cena: CenaDoSinal, m: { y: number; w: number; h: number }): Estado => {
    const y = S.VH * (0.5 - m.y);
    /* O objeto cabe numa caixa de 0,52 da altura da janela com tamanho 1; a folga deixa espaço para girar. */
    const s = Math.min(m.h / 0.56, (m.w * S.VW) / S.VH / 0.62);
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
      case 'objeto':
        return S.objeto(cena.nome, { y, s });
      case 'texto':
        return S.text(cena.texto, { y, w: m.w * 0.94, h: m.h * 0.82, hot: cena.destaque ? 1 : 0 });
      case 'medida':
        return S.medida(Math.max(0, Math.min(1, cena.fracao)), cena.texto, { y, r: S.VH * Math.min(m.h * 0.42, 0.19) });
      case 'forma':
        return S.forma(cena.nome, { y, r: S.VH * m.h * 0.4 });
    }
  };

  const mostrar = (ms: number) => {
    pedido = cenaPedida();
    quadrosParado = 0;
    if (!pedido) {
      semCenaDesde = performance.now();
      S.dim(0);
      return;
    }
    const m = medir(pedido.lugar);
    if (!m.w || !m.h) return;
    semCenaDesde = 0;
    S.dorme = false;
    lugar = { x: m.x, y: m.y };
    const viva = pedido.cena.tipo === 'onda' || pedido.cena.tipo === 'som';
    S.firme = !viva;
    S.viva = pedido.cena.tipo === 'som';
    S.level = 0.35;
    S.dim(1);
    S.off(viva && pedido.cena.tipo === 'onda' ? 0 : (m.x - 0.5) * S.VW, 0);
    S.go(montar(pedido.cena, m), o.parado ? 1 : ms);
  };
  const parar = assinarCenas(() => {
    const nova = cenaPedida();
    if (nova !== pedido) mostrar(1300);
  });

  S.run(() => {
    if (!pedido) {
      if (semCenaDesde && performance.now() - semCenaDesde > ADORMECE_MS) S.dorme = true;
      return;
    }
    const m = medir(pedido.lugar);
    /* Rolou para fora: some e descansa. O observador abaixo acorda. */
    const fora = m.y + m.h / 2 < 0 || m.y - m.h / 2 > 1;
    if (fora) {
      S.dorme = true;
      return;
    }
    /* A cena anda com a página: o lugar rolou, as partículas vão junto. */
    const dx = pedido.cena.tipo === 'onda' ? 0 : (m.x - 0.5) * S.VW;
    S.off(dx, (lugar.y - m.y) * S.VH);
    const v = pedido.nivel?.() ?? 0;
    S.vozT = v;
    for (let i = 0; i < 24; i++) faixas[i] = v * Math.exp(-((i - 5) ** 2) / 26) * (0.7 + 0.5 * Math.random());
    S.audio(!!pedido.nivel, faixas);
    /* Menos movimento: a cena assenta em poucos quadros e o palco dorme com ela à vista. */
    if (o.parado && !pedido.nivel && ++quadrosParado > 12) S.dorme = true;
  });
  const acordar = () => {
    if (!pedido) return;
    if (o.parado) quadrosParado = 0;
    S.dorme = false;
  };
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
      pintar();
      acordar();
    },
    encerrar() {
      parar();
      window.clearTimeout(espera);
      window.removeEventListener('resize', aoRedimensionar);
      window.removeEventListener('pointerdown', aoTocar, true);
      document.removeEventListener('scroll', aoRolar, { capture: true });
      S.encerra();
    },
  };
}
