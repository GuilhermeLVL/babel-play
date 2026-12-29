import type { Esqueleto } from '../motor/esqueleto';
import { DIRECAO_DOS_CAPITULOS } from './direcaoDosCapitulos';

/**
 * A DIREÇÃO DE CADA CENA EM BOLINHAS: o que fica atrás do quê, de onde vem a luz, onde estão os olhos e a boca. Medidas em
 * pontos da imagem (800 × 538). O que as peças do corpo fazem continua em `motor/cenas*.js`.
 */
export type Quatro = [number, number, number, number];
export interface Camada {
  /** A camada do arquivo de pontos. */
  l: number;
  /** De outra cena: o coelho pequeno que passa correndo na toca. */
  outra?: string;
  /** Deslocamento x, y, escala, giro. */
  loc: Quatro;
  /** Em volta de que ponto gira e cresce. */
  pv: [number, number];
  prof: number;
  /** Largura: -1 espelha, perto de 0 fica de perfil. */
  quer: number;
  /** Repetição sem fim: quanto andou em x e y, e de quanto em quanto repete (0 = não repete). */
  rola: Quatro;
  base: [number, number];
  /** De onde nasce (x, y), quanto já nasceu e quanto aparece. */
  org: Quatro;
  /** Na viagem cada camada conta uma vez só; as cópias ficam de fora. */
  copia?: boolean;
  desl: number;
  /** Tapa o que está atrás. */
  tapa: boolean;
  foco: number;
}
export interface Vida {
  t: number;
  /** Segundos desde que esta cena entrou. */
  tCena: number;
  esq: Esqueleto | null;
  /** Quando o coelho pequeno saiu correndo (0 = não saiu). */
  pulo: number;
  zoom: number;
}
export interface DirecaoDeCena {
  cy: number;
  /** Quanto da cena tem de caber, em largura e altura, seja qual for a janela. */
  cabe: [number, number];
  /** Até onde o cenário vai, de lado a lado. */
  largo?: [number, number];
  /** O mesmo, de cima a baixo. */
  alto?: [number, number];
  /** x, y, alcance, força. */
  luz: Quatro;
  luzDaNoite?: Quatro;
  /** Lugar fechado: a parede só aparece perto da luz, e o papel é escuro mesmo de dia. */
  fechado?: boolean;
  raios?: Quatro;
  olhos?: Quatro[];
  boca?: [number, number, number];
  camadas(v: Vida): Camada[];
  /** A luz anda com alguém: devolve o lugar dela agora. */
  luzEm?(v: Vida): [number, number];
  /** A câmera não passa da borda de cima nem da de baixo quando chega perto. */
  presa?: boolean;
  /** Como chega na primeira vez do episódio: [viagem, segundos]. */
  chega?: [number, number];
}

const camada = (l: number, o: Partial<Camada> = {}): Camada => ({
  l,
  loc: [0, 0, 1, 0],
  pv: [400, 270],
  prof: 0,
  quer: 1,
  rola: [0, 0, 0, 0],
  base: [0, 0],
  org: [0, 0, 1, 1],
  desl: 0,
  tapa: true,
  foco: 0,
  ...o,
});
const misto = (a: number, b: number, k: number) => a + (b - a) * k;
export const suave = (a: number, b: number, x: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** Os objetos do poço, na ordem das camadas 1 a 7: o retângulo de cada um na gravura. */
const OBJETOS: Record<string, [number, Quatro]> = {
  prat1: [1, [128, 58, 288, 198]],
  prat2: [2, [98, 222, 252, 372]],
  prat3: [3, [522, 104, 688, 244]],
  mapa: [4, [176, 408, 356, 537]],
  livro1: [5, [288, 18, 382, 112]],
  livro2: [6, [596, 248, 700, 346]],
  lampiao: [7, [440, 0, 517, 154]],
};
const ALTURA_DO_POCO = 700;
const lampiao = (t: number): [number, number] => [545 + 34 * Math.sin(t * 0.52), 92 + 24 * Math.sin(t * 0.71 + 1)];

/** O coelho pequeno corre pela terra, pula e some no buraco. */
function coelhoNaToca(v: Vida): Camada[] {
  if (!v.pulo || v.t - v.pulo > 1.3) return [];
  const u = (v.t - v.pulo) / 1.15;
  const x = misto(150, 604, u);
  const s = (u - 0.55) / 0.45;
  const y =
    u < 0.55
      ? misto(560, 452, u / 0.55) - 26 * Math.abs(Math.sin(u * 14))
      : misto(452, 326, s) - 78 * Math.sin(s * Math.PI);
  return [
    camada(6, {
      outra: 'c1',
      copia: true,
      loc: [x - 400, y - 260, misto(0.52, 0.15, suave(0.35, 1, u)), misto(-0.12, 0.5, suave(0.7, 1, u))],
      pv: [400, 260],
      prof: 0.6,
      org: [0, 0, 1, 1 - suave(0.9, 1.06, u)],
    }),
  ];
}

const FUNDO_E_GRAVURA = (prof: number) => () => [camada(0, { prof, tapa: false }), camada(1)];

const CAPITULO_1: Record<string, DirecaoDeCena> = {
  c0: {
    cy: 285,
    cabe: [620, 450],
    luz: [650, 60, 260, 1],
    luzDaNoite: [490, 215, 190, 1],
    raios: [610, 120, 2.25, 1],
    olhos: [
      [302, 236, 10, 7],
      [321, 233, 8, 7],
    ],
    boca: [304, 256.5, 5],
    camadas: FUNDO_E_GRAVURA(-3.4),
  },
  c1: {
    cy: 262,
    cabe: [600, 480],
    largo: [-300, 1300],
    luz: [660, -40, 330, 1],
    luzDaNoite: [585, 230, 190, 1],
    olhos: [[489, 151, 15, 15]],
    boca: [511, 206, 7],
    camadas: (v) => {
      const d = v.esq?.dist ?? 0;
      const L = [camada(0, { prof: -4, rola: [d * 0.03, 0, 1600, 0], base: [-300, 0], tapa: false })];
      [0.07, 0.16, 0.42].forEach((q, i) =>
        L.push(camada(1 + i, { prof: -3.2 + i * 0.9, rola: [d * q, 0, 1600, 0], base: [-300, 0] })),
      );
      for (const l of [4, 5])
        for (const desl of [0, -880, 880])
          L.push(camada(l, { rola: [d, 0, 880, 0], base: [-45, 0], desl, copia: desl !== 0 }));
      L.push(camada(6));
      /* o mato que passa rente à câmera */
      const volta = 1500;
      for (let i = 0; i < 2; i++)
        L.push(
          camada(7, {
            loc: [i * volta - ((d * 2.1) % volta) + 700, 215, 1.5, 0],
            pv: [110, 440],
            prof: 1.2,
            foco: 0.75,
            tapa: false,
            copia: i > 0,
            org: [0, 0, 1, 1 - suave(0.98, 1.2, v.zoom)],
          }),
        );
      return L;
    },
  },
  c2: {
    cy: 285,
    cabe: [700, 470],
    luz: [150, 40, 330, 1],
    luzDaNoite: [430, 190, 200, 1],
    raios: [250, 90, 0.95, 1],
    olhos: [[407, 227, 9, 10]],
    camadas: (v) => [camada(0, { prof: -3, tapa: false }), camada(1), ...coelhoNaToca(v)],
  },
  c3: {
    cy: 290,
    cabe: [620, 520],
    largo: [-92, 892],
    alto: [-90, 600],
    fechado: true,
    luz: [545, 92, 210, 1],
    luzEm: (v) => lampiao(v.t),
    olhos: [
      [349, 206, 9, 7],
      [370, 201, 8, 7],
    ],
    boca: [366, 223, 6],
    camadas: (v) => {
      const d = v.esq?.dist ?? 0;
      const t = v.t;
      const H = ALTURA_DO_POCO;
      const sobe = (y: number, q: number) => ((((y - d * q) % H) + H) % H) - 95;
      const objeto = (nome: string, x: number, y: number, s: number, giro: number, o: Partial<Camada>) => {
        const [l, b] = OBJETOS[nome];
        const pv: [number, number] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
        return camada(l, { loc: [x - pv[0], y - pv[1], s, giro], pv, ...o });
      };
      const [lx, ly] = lampiao(t);
      return [
        camada(0, { prof: -3, rola: [0, d, 0, H], base: [0, -95], tapa: false }),
        objeto('prat3', 250, sobe(500, 0.8), 0.55, 0, { prof: -2.6, copia: true }),
        objeto('prat1', 560, sobe(150, 0.8), 0.55, 0, { prof: -2.6, copia: true, quer: -1 }),
        objeto('prat1', 120, sobe(130, 1), 1, 0, { prof: -1.4 }),
        objeto('prat2', 690, sobe(470, 1), 1, 0, { prof: -1.4, quer: -1 }),
        objeto('prat3', 660, sobe(160, 1), 1, 0, { prof: -1.4 }),
        objeto('livro1', 215 + 18 * Math.sin(t * 0.5), 110 + 40 * Math.sin(t * 0.37), 0.95, t * 0.35, { prof: -0.4 }),
        objeto(
          'mapa',
          175 + 14 * Math.sin(t * 0.6 + 1),
          440 + 34 * Math.sin(t * 0.43 + 2),
          0.92,
          0.35 * Math.sin(t * 0.5),
          {
            prof: 0.5,
          },
        ),
        objeto('livro2', 655 + 20 * Math.sin(t * 0.45 + 3), 330 + 46 * Math.sin(t * 0.33 + 1), 0.95, -t * 0.27, {
          prof: 0.3,
        }),
        objeto('lampiao', lx, ly - 8, 0.95, 0.16 * Math.sin(t * 1.3), { prof: -0.2 }),
        camada(8, { pv: [420, 330], loc: [0, 0, 1, 0.05 * Math.sin(t * 0.6)] }),
      ];
    },
  },
  c4: {
    cy: 268,
    cabe: [620, 530],
    largo: [-92, 892],
    alto: [-34, 594],
    fechado: true,
    luz: [400, 170, 230, 1],
    olhos: [
      [392.5, 312, 2.2, 2.6],
      [406.5, 312, 2.2, 2.6],
    ],
    boca: [400, 321.5, 2.5],
    camadas: FUNDO_E_GRAVURA(-1.5),
  },
  c5: {
    cy: 272,
    cabe: [640, 565],
    largo: [-92, 892],
    alto: [-34, 594],
    luz: [560, 40, 330, 1],
    luzDaNoite: [400, 130, 250, 1.1],
    camadas: FUNDO_E_GRAVURA(-2.4),
  },
  c6: {
    cy: 300,
    cabe: [770, 470],
    largo: [-92, 892],
    alto: [-34, 594],
    luz: [665, 240, 300, 1],
    luzDaNoite: [665, 240, 220, 1.1],
    olhos: [[506, 261, 6, 4.5]],
    boca: [514, 288, 5],
    camadas: FUNDO_E_GRAVURA(-1),
  },
  c7: {
    cy: 265,
    cabe: [560, 545],
    largo: [-92, 892],
    alto: [-34, 594],
    luz: [560, 40, 330, 1],
    luzDaNoite: [475, 160, 230, 1.1],
    camadas: FUNDO_E_GRAVURA(-2.4),
  },
  c8: {
    cy: 272,
    cabe: [680, 565],
    largo: [-92, 892],
    alto: [-34, 594],
    luz: [480, 20, 340, 1],
    luzDaNoite: [230, 270, 260, 1.15],
    olhos: [[242.5, 290.6, 3, 3.5]],
    boca: [254.6, 303, 3],
    camadas: FUNDO_E_GRAVURA(-2.4),
  },
  /* A portinha: a chave chega, gira, a porta abre e o jardim aparece. As três células da imagem se sobrepõem na moldura. */
  porta: {
    cy: 285,
    cabe: [600, 555],
    largo: [-92, 892],
    alto: [-34, 594],
    luz: [400, 250, 300, 1],
    luzDaNoite: [400, 270, 230, 1.2],
    camadas: (v) => {
      const t = v.tCena;
      const abre = suave(3.8, 6.6, t);
      const S = 0.84;
      /* um ponto da célula da moldura (0 a 630) na cena */
      const naCena = (x: number, y: number): [number, number] => [400 + (x - 315) * S, 285 + (y - 330) * S];
      const moldura: Partial<Camada> = { pv: [315, 330], loc: [400 - 315, 285 - 330, S, 0] };
      const [dobradica, meio] = naCena(156, 330);
      const chega = suave(1.4, 2.7, t);
      const [cx, cy] = naCena(470 - 90 * chega, 414);
      const vira = suave(2.8, 3.7, t);
      return [
        camada(0, { ...moldura, prof: -0.6, tapa: false }),
        camada(1, moldura),
        camada(4, { ...moldura, prof: -0.2, org: [0, 0, 1, suave(3.5, 4.3, t)] }),
        /* a dobradiça fica à esquerda: a porta estreita em volta dela */
        camada(2, {
          pv: [786, 330],
          loc: [dobradica - 786, meio - 330, S, 0],
          quer: misto(1, 0.22, abre),
          prof: 0.1,
        }),
        camada(3, {
          pv: [1510, 310],
          loc: [cx - 1510, cy - 310, S * 0.8, vira * 1.57],
          prof: 0.6,
          org: [cx, cy + 60, suave(0.7, 1.7, t), 1 - suave(3.7, 4.2, t)],
        }),
      ];
    },
  },
};

/** Do capítulo 2 em diante as cenas têm todas as mesmas duas camadas: o que muda de uma para outra é só dado. */
export const DIRECAO: Record<string, DirecaoDeCena> = {
  ...CAPITULO_1,
  ...Object.fromEntries(
    Object.entries(DIRECAO_DOS_CAPITULOS).map(([nome, d]) => [
      nome,
      { ...d, presa: true, camadas: FUNDO_E_GRAVURA(-2.4) },
    ]),
  ),
};

/** O papel de cada luz: alto, baixo e quanto da cor de cada bolinha passa para a sombra de papel (cheio, tinta, chão). */
export interface Papel {
  alto: string;
  baixo: string;
  tinge: [number, number, number];
}
export const PAPEL_DA_CENA = {
  dia: { alto: '#eaf0ea', baixo: '#f4ead3', tinge: [0.55, 0.42, 0.42] },
  noite: { alto: '#0f1836', baixo: '#0b1022', tinge: [0.55, 0.5, 0.45] },
  /* dentro do poço e do salão: escuro quente */
  fechado: { alto: '#1d1820', baixo: '#0e0b13', tinge: [0.5, 0.4, 0.4] },
} satisfies Record<string, Papel>;
export type Luz = keyof typeof PAPEL_DA_CENA;
export { camada as novaCamada };
