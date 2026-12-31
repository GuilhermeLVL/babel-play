import type { DesenhoDoTrecho, MomentoForte, TrechoDaHistoria } from '../../core/historia/tipos';
import type { CoresDoSinal } from '../sinal/coresDoTema';
import { andaMola, passoDaMola } from './motor/atuacao';
import { boneco, type ContextoDoBoneco, montaCena, type Peca } from './motor/boneco';
import { sn, su } from './motor/cenas';
import { type Caixa, type Camera, type Cena, criarMotor, type TemaDoMotor } from './motor/motor';
import { CENAS } from './motor/todasAsCenas';

/** Como as partículas viajam de uma cena para a outra: [tipo, força, foco x, foco y, ms]. 1 mergulho, 2 vento, 3 queda, 4 portal, 5 redemoinho, 6 poeira. */
type Passagem = [number, number, number, number, number];
const PASSAGENS: Record<string, Passagem> = {
  c0: [6, 1, 400, 270, 2000],
  c1: [2, 1, 400, 270, 2100],
  c2: [2, 0.7, 400, 270, 2100],
  c3: [1, 1.1, 592, 315, 2700],
  c4: [3, 0.9, 400, 270, 2300],
  c5: [1, 0.8, 400, 290, 2400],
  porta: [5, 0.8, 400, 60, 2300],
  c6: [1, 1, 315, 380, 2600],
  c7: [6, 1.1, 400, 270, 2000],
  c8: [5, 1, 470, 190, 2500],
};
/** As cenas sem passagem própria alternam estas, pelo lugar delas na folha. */
const PASSAGENS_VARIADAS: readonly Passagem[] = [
  [6, 1, 400, 270, 2000],
  [2, 0.8, 400, 270, 2100],
  [1, 0.9, 400, 280, 2400],
  [3, 0.8, 400, 270, 2300],
  [5, 0.8, 400, 270, 2300],
];
const passagemDaCena = (nome: string): Passagem =>
  PASSAGENS[nome] ?? PASSAGENS_VARIADAS[(Number(nome.slice(1)) || 0) % 5];
/** Os desenhos soltos alternam três passagens curtas. */
const PASSAGENS_DOS_DESENHOS: [number, number][] = [
  [6, 0.75],
  [2, 0.55],
  [5, 0.5],
];
const LADO = 196;
const COLUNAS = 10;
const CENAS_GUARDADAS = 10;
/* A câmera é uma mola que chega sem passar do ponto: sai devagar, chega devagar, e mudar de alvo no meio do caminho não dá
   tranco (a velocidade continua). Em oscilações por segundo. */
const MOLA_DA_CAMERA = 0.66;
const MOLA_DO_FOCO = 0.52;
const EIXOS = ['x', 'y', 'z'] as const;
/* Pausada, a cena freia em pouco mais de um segundo, passa a metade dos quadros e depois dorme, até alguém mexer. */
const FREIO_DA_PAUSA = 2.6;
const DORME_DEPOIS_DE = 3500;

export interface AlvoNaTela {
  /** Centro e tamanho em fração da janela (0 a 1): vale com qualquer zoom do texto. */
  x: number;
  y: number;
  lado: number;
  visivel: boolean;
}

export interface OpcoesDaCena {
  muda: boolean;
  /** A cena aparece pela primeira vez: começa do início em vez de continuar de onde parou. */
  primeira: boolean;
  ms?: number;
  /** O espaço que a folha aberta (menu, jogo, fim) deixa livre acima dela, em px. Sem isto, o espaço da leitura. */
  livre?: EspacoLivre | null;
}
export interface EspacoLivre {
  topo: number;
  base: number;
}

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
const luminancia = (c: string) => {
  const [r, g, b] = hex(c).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * O PALCO: onde os trechos viram partículas. Recebe um trecho e mostra a cena dele; recebe a palavra dita e faz o desenho
 * aparecer ou a cena reagir. Não sabe de React nem de episódio. `null` = este aparelho não tem WebGL 2 (a tela mostra o
 * texto e a voz, sem desenho).
 */
export async function criarPalco(
  canvas: HTMLCanvasElement,
  o: {
    pasta: string;
    cores: () => CoresDoSinal;
    parado: boolean;
    volume: () => number;
    aoMoverAlvos?: (a: AlvoNaTela[]) => void;
  },
) {
  const THREE = (await import('./motor/tres')) as unknown as typeof import('three');
  const tema: TemaDoMotor = {
    claro: false,
    c: ['#000000', '#ffffff', '#ff6633'],
    hex,
    mat: 0,
    esc: 1,
    st: { flu: 1 },
    fis: { k: 38, c: 7.2, w: 0.22, f: 3.2, g: 0, t: 0, u: 0 },
  };
  const pintar = () => {
    const c = o.cores();
    tema.c = [c.fundo, c.traco, c.destaque];
    tema.claro = luminancia(c.fundo) > 0.35;
  };
  pintar();
  const motor = criarMotor(THREE, canvas, tema, { parado: o.parado });
  if (!motor) return null;
  const S = motor;

  const imagens = new Map<string, Promise<HTMLImageElement>>();
  const ctx: ContextoDoBoneco = {
    S,
    THREE,
    parado: o.parado,
    imagem(nome) {
      let p = imagens.get(nome);
      if (!p) {
        p = new Promise((ok, erro) => {
          const m = new Image();
          m.onload = () => ok(m);
          m.onerror = () => {
            imagens.delete(nome);
            erro(new Error(`historia: ${nome}.webp não abriu`));
          };
          m.src = `${o.pasta}${nome}.webp`;
        });
        imagens.set(nome, p);
      }
      return p;
    },
  };

  let vivo = true;
  let pedido = 0;
  let trecho: TrechoDaHistoria | null = null;
  let cena: Cena | null = null;
  let anterior: Cena | null = null;
  let trocas = 0;
  let andando = false;
  const desvio = [0, 0];
  /** `[lugar, velocidade]` de cada eixo da câmera e, no fim, do desvio para o foco (x e y). */
  const molas = new Float64Array(10);
  const passoDaCamera = { xx: 1, xv: 0, vx: 0, vv: 1 };
  const passoDoFoco = { xx: 1, xv: 0, vx: 0, vv: 1 };
  let parouEm = 0;
  const faixas = new Float32Array(24);
  const prontas = new Map<string, Promise<Cena | null>>();

  S.forca = 1.15;
  S.par = 1.7;
  S.solta1 = true;
  S.level = 0.2;

  /** A cena ocupa o espaço que sobra acima do texto, em qualquer tela. */
  const caixa = (vago?: EspacoLivre | null): Caixa => {
    const W = innerWidth;
    const H = innerHeight;
    if (vago) {
      const alto = Math.max(80, vago.base - vago.topo);
      return { w: S.phone ? 0.92 : 0.7, h: (alto / H) * 0.94, y: S.VH * (0.5 - (vago.topo + alto / 2) / H) };
    }
    const letra = Math.min(38, Math.max(23, W * 0.025));
    const texto = S.phone ? letra * 5.1 + 82 : letra * 2.56 + 62;
    const topo = S.phone ? 64 : 14;
    const livre = Math.max(H * 0.36, H - texto - (S.phone ? 128 : 100) - topo);
    return { w: S.phone ? 0.92 : 0.7, h: (livre / H) * 0.86, y: S.VH * (0.5 - (topo + livre / 2) / H) };
  };

  /** Um ponto da imagem no espaço das partículas. */
  const ponto = (x: number, y: number, c: Cena | null = cena): [number, number] =>
    c ? [(x - c.mp.cx) * c.mp.k, (c.mp.cy - y) * c.mp.k + c.mp.y] : [0, 1];

  async function montarDesenhos(lista: DesenhoDoTrecho[], b: Caixa): Promise<Cena | null> {
    const n = lista.length;
    const colunas = n < 4 ? n : 3;
    const linhas = Math.ceil(n / colunas);
    const cw = 236;
    const ch = 212;
    const folha = await ctx.imagem('desenhos');
    const tela = document.createElement('canvas');
    tela.width = colunas * cw;
    tela.height = linhas * ch;
    const x = tela.getContext('2d');
    if (!x) return null;
    const sobra = n % colunas;
    const centros: [number, number][] = [];
    const pecas = lista.map((d, i): Peca => {
      const lado = LADO * Math.min(d.escala ?? 1, 1.08);
      const X = ((i % colunas) + 0.5) * cw + (linhas > 1 && sobra && i >= n - sobra ? ((colunas - sobra) * cw) / 2 : 0);
      const Y = (Math.floor(i / colunas) + 0.5) * ch;
      centros.push([X, Y]);
      x.save();
      x.translate(X, Y);
      if (d.vira) x.rotate(Math.PI);
      x.drawImage(
        folha,
        (d.d % COLUNAS) * LADO,
        Math.floor(d.d / COLUNAS) * LADO,
        LADO,
        LADO,
        -lado / 2,
        -lado / 2,
        lado,
        lado,
      );
      x.restore();
      const jeito = { X: 0, Y: 0, sx: 1, sy: 1, al: 0, gira: 0, o: 0 };
      return {
        n: `i${i}`,
        sr: 1,
        z: 0,
        bl: 0,
        p: [X - cw / 2, Y - ch / 2, X + cw / 2, Y - ch / 2, X + cw / 2, Y + ch / 2, X - cw / 2, Y + ch / 2],
        v: [X, Y],
        m: (t, r) => {
          const nasce = r.mk?.[i];
          const some = r.sk?.[i];
          const idade = nasce == null ? -1 : t - nasce;
          const indo = some == null ? 0 : t - some;
          /* Nasce: cresce, passa do tamanho e volta; enquanto isso estica e amassa, sem mudar de volume.
             Vai embora: encolhe um tico (toma impulso) e só então sobe, cada vez mais depressa. */
          const salto = idade < 0 ? 0.001 : 1 - Math.exp(-6.5 * idade) * Math.cos(10.5 * idade);
          const mole = idade < 0 ? 1 : 1 + 0.16 * Math.exp(-5.2 * idade) * Math.sin(12.5 * idade);
          const impulso = 1 - 0.1 * Math.sin(Math.PI * Math.min(1, indo / 0.24));
          const saida = Math.max(0, indo - 0.12);
          const tamanho = salto * impulso * (1 + saida * saida * 1.7);
          jeito.Y = -7 * sn(t, 4.2, i * 1.7) - 150 * saida * saida;
          jeito.sx = tamanho / mole;
          jeito.sy = tamanho * mole;
          jeito.al = idade < 0 ? 0 : Math.min(1, idade * 6) * (1 - su(0.12, 0.72, indo));
          jeito.gira = 8 * sn(t, 6.4, i * 1.3);
          /* balança ao chegar, para lados alternados, e assenta */
          jeito.o = idade < 0 ? 0 : (i % 2 ? -7 : 7) * Math.exp(-3.4 * idade) * Math.cos(8 * idade);
          return jeito;
        },
      };
    });
    const c = S.tinta(tela, 0, 0, tela.width, tela.height, {
      ...b,
      w: b.w * (n > 3 ? 0.82 : n === 1 ? 0.6 : 0.95),
      h: b.h * (n === 2 ? 0.82 : n > 1 ? 0.94 : 0.84),
      pose: 1,
    });
    if (!c) return null;
    const camera = (t: number): Camera => ({ z: 10.1 - 0.7 * su(0, 9, t), x: 0.55 * sn(t, 12), y: 0.12 * sn(t, 9) });
    boneco(ctx, c, pecas, { cam: camera });
    c.camera = camera;
    c.centros = centros;
    return c;
  }

  const montar = (t: TrechoDaHistoria, livre?: EspacoLivre | null): Promise<Cena | null> => {
    const nome = t.cena === 'desenhos' ? JSON.stringify(t.desenhos) : t.cena;
    const id = `${nome}|${innerWidth}x${innerHeight}|${livre ? `${livre.topo}-${livre.base}` : ''}`;
    const pronta = prontas.get(id);
    if (pronta) return pronta;
    const p = (async () => {
      const b = caixa(livre);
      if (t.cena === 'desenhos') return montarDesenhos(t.desenhos ?? [], b);
      const def = CENAS[t.cena];
      if (!def) return null;
      let c: Cena | null;
      if (t.cena === 'porta') {
        c = S.tinta(await ctx.imagem('porta'), 0, 0, 1890, 630, { ...b, pose: 1, larg: 630 });
        if (c) boneco(ctx, c, def.ps, def);
      } else c = await montaCena(ctx, t.cena, b);
      if (c) c.camera = def.cam;
      return c;
    })();
    prontas.set(id, p);
    p.catch(() => prontas.delete(id));
    if (prontas.size > CENAS_GUARDADAS) prontas.delete(prontas.keys().next().value as string);
    return p;
  };

  const ajustarRitmo = () => {
    const r = cena?.rig;
    if (r) {
      r.vai = andando ? 1 : 0;
      r.rit = trecho?.ritmo ?? 0;
    }
    S.clima = trecho?.clima ?? 0.35;
  };

  async function mostrar(t: TrechoDaHistoria, { muda, primeira, ms, livre }: OpcoesDaCena): Promise<void> {
    const eu = ++pedido;
    trecho = t;
    andando = true;
    if (!muda && cena) {
      ajustarRitmo();
      S.dim(1);
      return;
    }
    let nova: Cena | null;
    try {
      nova = await montar(t, livre);
    } catch {
      nova = null; /* a imagem não abriu: o texto e a voz seguem sem ela */
    }
    if (!vivo || !nova || eu !== pedido) return;
    const soltos = t.cena === 'desenhos';
    const r = nova.rig;
    if (soltos || primeira || !r.t) {
      r.zera();
      if (!primeira && (t.cena === 'c8' || t.cena === 'porta')) r.t = 11;
    } else r.nova = 1;
    if (soltos) {
      const lista = t.desenhos ?? [];
      r.sk = [];
      const nenhumNasceu = lista.every((d) => d.palavra >= 0 || d.palavra === -2);
      r.mk = lista.map((d, i) => (d.some || d.palavra === -1 || (!i && nenhumNasceu && !t.escondido) ? -9 : null));
    }
    cena = nova;
    ajustarRitmo();
    /* O grão tem o tamanho que fecha a tinta: cena com muito preto pede ponto maior. */
    S.zoom = Math.max(1.3, Math.min(2.6, (1.62 * nova.esp) / Math.max(1.35, Math.min(2.1, innerHeight / 520))));
    S.viva = true;
    S.firme = true;
    S.rijo = 90;
    S.fala(false);
    S.dim(1);
    S.giro.rx = 0;
    const { cx, cy } = nova.mp;
    const p: Passagem = soltos
      ? [...PASSAGENS_DOS_DESENHOS[trocas++ % 3], cx, cy, 1250]
      : primeira
        ? passagemDaCena(t.cena)
        : [6, 0.7, cx, cy, 1450];
    /* Mergulho e redemoinho saem do centro da cena que está acabando; os outros, do foco da que chega. */
    const deDentro = (p[0] === 1 || p[0] === 5) && !soltos;
    const de = anterior ?? nova;
    const foco = deDentro && de.centros ? ponto(de.mp.cx, de.mp.cy, de) : ponto(p[2], p[3], deDentro ? de : nova);
    anterior = nova;
    S.passagem(p[0], p[1], foco[0], foco[1]);
    S.go(nova, o.parado ? 1 : (ms ?? p[4]), nova.camera?.(r.t), p[0] === 2 ? 0 : p[0] === 3 || p[0] === 6 ? 0.35 : 0.8);
  }

  function momento(m: MomentoForte) {
    if (o.parado || !cena || S.tw) return;
    const [x, y] = ponto(m.x ?? cena.mp.cx, m.y ?? cena.mp.cy);
    S.salto(x, y, {
      tipo: m.tipo,
      f: m.forca,
      d: m.dura ?? (m.tipo === 4 ? 2.6 : m.tipo === 2 ? 1.5 : 1.7),
      at: m.tipo === 4 ? 0.6 : m.tipo === 2 ? 0.35 : 0.15,
      q: m.parte ?? 0.3,
      r: m.raio ?? 1.6,
      cam: m.camera,
    });
  }

  function moverAlvos() {
    if (!o.aoMoverAlvos || trecho?.interacao?.tipo !== 'tocar' || !cena?.centros) return;
    const { mp, rig, centros } = cena;
    const u = innerHeight / S.VH;
    const lado = Math.max(64, Math.min(mp.sw / (centros.length < 4 ? centros.length : 3), mp.sh) * mp.k * u * 0.98);
    o.aoMoverAlvos(
      centros.map(([cx, cy], i) => {
        const q = ponto(cx, cy);
        const [x, y] = S.proj(q[0] + desvio[0], q[1] + desvio[1], 0);
        return {
          x: x / innerWidth,
          y: y / innerHeight,
          lado: lado / innerWidth,
          visivel: rig.mk?.[i] != null && !S.tw,
        };
      }),
    );
  }

  /** A cena está pausada e nada mais se mexe: o palco freia, economiza e dorme. Qualquer pedido novo o acorda. */
  function descansar(dt: number) {
    S.fluxo += ((andando ? 1 : 0) - S.fluxo) * (1 - Math.exp(-dt * FREIO_DA_PAUSA));
    const agora = performance.now();
    /* com menos movimento pedido não há o que manter andando: desenha o pedido e dorme */
    if ((andando && !o.parado) || S.tw || S.sl || S.solto > 0.03 || agora - S.mexeu < DORME_DEPOIS_DE) parouEm = agora;
    const parado = agora - parouEm;
    S.calma = parado > 600;
    if (parado > DORME_DEPOIS_DE) S.dorme = true;
  }

  S.run((_t, dt) => {
    descansar(dt);
    /* A voz mexe nas partículas: o volume gravado, no instante do áudio. */
    const v = o.volume();
    S.vozT = v;
    for (let i = 0; i < 24; i++) faixas[i] = v * Math.exp(-((i - 5) ** 2) / 26) * (0.7 + 0.5 * Math.random());
    S.audio(v > 0, faixas);
    /* A câmera chega perto do que está sendo contado, sem pressa. */
    const foco = andando && !o.parado ? trecho?.foco : undefined;
    let ax = 0;
    let ay = 0;
    if (foco && cena) {
      const p = ponto(foco[0], foco[1]);
      ax = -p[0] * 0.6;
      ay = (cena.mp.y - p[1]) * 0.6;
    }
    passoDaMola(MOLA_DO_FOCO, 1, dt, passoDoFoco);
    desvio[0] = andaMola(molas, 6, ax, passoDoFoco);
    desvio[1] = andaMola(molas, 8, ay, passoDoFoco);
    S.off(desvio[0], desvio[1]);
    moverAlvos();
    if (!cena?.camera || S.tw || o.parado) {
      /* a troca de cena leva a câmera por conta dela: a mola retoma de onde ela parar */
      for (let i = 0; i < 3; i++) {
        molas[i * 2] = S.cam[EIXOS[i]] ?? 0;
        molas[i * 2 + 1] = 0;
      }
      return;
    }
    const c = cena.camera(cena.rig.t);
    passoDaMola(MOLA_DA_CAMERA, 1, dt, passoDaCamera);
    for (let i = 0; i < 3; i++) {
      const alvo = c[EIXOS[i]];
      if (alvo === undefined) continue;
      S.cam[EIXOS[i]] = andaMola(molas, i * 2, i === 2 && foco ? alvo / (foco[2] || 1.2) : alvo, passoDaCamera);
    }
  });

  /** Todo pedido de fora passa por aqui: acorda o laço antes de mexer na cena. */
  const acordado =
    <A extends unknown[], R>(f: (...a: A) => R) =>
    (...a: A): R => {
      parouEm = performance.now();
      S.acorda();
      return f(...a);
    };

  return {
    mostrar: acordado(mostrar),
    preparar: (t: TrechoDaHistoria) => void montar(t).catch(() => {}),
    /** A palavra `n` acabou de ser dita. */
    palavra: acordado((n: number) => {
      const r = cena?.rig;
      if (!trecho) return;
      trecho.desenhos?.forEach((d, i) => {
        if (d.palavra !== n || !r?.mk || !r.sk) return;
        if (d.some) r.sk[i] = r.t;
        else r.mk[i] ??= r.t;
      });
      if (trecho.escurece === n) S.dim(0.16);
      const m = trecho.momentos?.find((q) => q.palavra === n);
      if (m) momento(m);
    }),
    ritmo: acordado((anda: boolean) => {
      andando = anda;
      ajustarRitmo();
    }),
    /** O desenho da rodada do jogo aparece (se estava escondido) e reage ao acerto ou ao erro. */
    reagir: acordado((acertou: boolean, seguidas: number = 1) => {
      const r = cena?.rig;
      if (r?.mk) r.mk[0] ??= r.t;
      if (!cena || o.parado) return;
      const [x, y] = ponto(cena.mp.cx, cena.mp.cy);
      if (acertou) S.salto(x, y, { tipo: 1, f: 1 + 0.15 * Math.min(4, seguidas), q: 0.4, r: 1.9, d: 1.6 });
      else S.salto(x, y, { tipo: 4, f: 0.8, d: 2 });
    }),
    festejar: acordado(() => {
      if (!cena || o.parado) return;
      const [x, y] = ponto(cena.mp.cx, cena.mp.cy);
      S.salto(x, y, { tipo: 1, f: 1.6, q: 0.5, r: 2.4, d: 2.4, cam: 0.4 });
    }),
    /** Um ponto da janela (px) salta para quem assiste. */
    saltarEm: acordado((x: number, y: number) => {
      if (!o.parado) S.salto(S.wx(x) - desvio[0], S.wy(y) - desvio[1], { tipo: 1, f: 1.15, q: 0.45, r: 0.9, d: 1.5 });
    }),
    baguncar: acordado(() => S.estoura()),
    /** O tema do app mudou. */
    pintar: acordado(pintar),
    /** A janela mudou de tamanho: as cenas guardadas eram da medida antiga. */
    medir: acordado(() => {
      S.size();
      prontas.clear();
    }),
    encerrar() {
      vivo = false;
      S.encerra();
    },
  };
}
export type Palco = NonNullable<Awaited<ReturnType<typeof criarPalco>>>;
