import type { DesenhoDoTrecho, MomentoForte, TrechoDaHistoria } from '../../core/historia/tipos';
import type { CoresDoSinal } from '../sinal/coresDoTema';
import {
  type Camada,
  DIRECAO,
  type DirecaoDeCena,
  type Luz,
  novaCamada,
  PAPEL_DA_CENA,
  type Quatro,
  suave,
} from './bolinhas/direcao';
import { criarEfeitos } from './bolinhas/efeitos';
import { criarPrograma } from './bolinhas/placa';
import {
  baixarPontos,
  CAMADAS,
  fundoDosDesenhos,
  juntarPontos,
  ordemDaViagem,
  paraViagem,
  PASSO,
  type Pontos,
  tamanhoDaViagem,
} from './bolinhas/pontos';
import { PAPEL, PONTOS, SOLTAS, VIAGEM } from './bolinhas/sombras';
import { andaMola, passoDaMola } from './motor/atuacao';
import { criarEsqueleto, type Esqueleto, LINHAS, PECAS, prepararPecas } from './motor/esqueleto';
import { CENAS } from './motor/todasAsCenas';
import type { AlvoNaTela, EspacoLivre, OpcoesDaCena, Palco } from './palco';

/** O tom da tela agora: o texto e os botões acompanham o papel da cena. */
export interface TomDoPalco {
  noite: boolean;
  papel: string;
}
export interface OpcoesDoPalcoEmBolinhas {
  pasta: string;
  cores: () => CoresDoSinal;
  parado: boolean;
  volume: () => number;
  aoMoverAlvos?: (a: AlvoNaTela[]) => void;
  aoMudarOTom?: (t: TomDoPalco) => void;
}

type Bola = 'fina' | 'grande';
interface NaPlaca {
  desenho: WebGLVertexArrayObject;
  buf: WebGLBuffer;
}
interface CenaPronta {
  chave: string;
  nome: string;
  pontos: Pontos;
  d: DirecaoDeCena;
  esq: Esqueleto | null;
  noite: boolean;
  luz: Luz;
  /** As poses dos últimos instantes: é daí que sai o rastro de cada bolinha. */
  fita: { t: number; o: Float32Array }[];
  poses: Float32Array;
  ossos: WebGLTexture | null;
  placa: NaPlaca | null;
  ordem: Uint32Array | null;
  viagens: Map<number, WebGLBuffer>;
  tCena: number;
  pulo: number;
  /** Os desenhos soltos: onde ficam, quando nasceram e quando foram embora. */
  soltos: { lugar: [number, number]; escala: number; d: DesenhoDoTrecho }[];
  nasceu: (number | null)[];
  saiu: (number | null)[];
  livre: EspacoLivre | null;
}
interface Quadro {
  cam: Quatro;
  ecra: Quatro;
  borda: Quatro;
  centro: [number, number];
  luz: Quatro;
  corLuz: readonly number[];
  ambiente: readonly number[];
  jeito: Quatro;
  /** Pontos do CSS por ponto da cena, sem o zoom. */
  k: number;
}
interface Viagem {
  de: CenaPronta | null;
  para: CenaPronta;
  modo: number;
  alvo: [number, number];
  dura: number;
  k: number;
}

/** De quantos em quantos segundos fica guardada uma pose. */
const PASSADO = 0.035;
const POSE = PECAS * LINHAS;
/** A tabela na placa: uma coluna por peça e quatro poses empilhadas (agora e três instantes atrás). */
const ALTO_DA_TABELA = LINHAS;
const CENAS_GUARDADAS = 8;
const DORME_DEPOIS_DE = 3500;
/** A gravura vai de 0 a 800: é até aí que a cena aparece de lado, rareando antes de acabar. */
const LARGO: [number, number] = [-6, 806];
const ALTO: [number, number] = [-34, 536];
const NADA: Quatro = [0, 0, 0, 0];
const MOLA_DA_CAMERA = 0.62;
/** Onde a cena fica quando nada pede a câmera. */
const ZOOM = 1.06;
/** As chegadas do capítulo 1, [viagem, segundos]; as dos outros estão na ficha de cada cena. */
const CHEGADAS: Record<string, [number, number]> = {
  c0: [0, 1.6],
  c1: [0, 1.6],
  c2: [0, 1.6],
  c3: [1, 2.1],
  c4: [3, 1.8],
  c5: [4, 1.7],
  porta: [1, 1.9],
  c6: [4, 1.8],
  c7: [0, 1.6],
  c8: [3, 1.8],
};
const ENTRE_DESENHOS: [number, number][] = [
  [0, 1.15],
  [4, 1.15],
  [3, 1.15],
];
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mistura = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
const limita = (a: number, b: number, x: number) => Math.min(b, Math.max(a, x));

const SO_DESENHOS: DirecaoDeCena = {
  cy: 270,
  cabe: [620, 440],
  luz: [560, -40, 420, 1],
  luzDaNoite: [400, 250, 330, 1.15],
  camadas: () => [],
};

/**
 * O PALCO EM BOLINHAS (openspec `historia-em-bolinhas`): o mesmo contrato de `palco.ts`, com cada cena desenhada por
 * dezenas de milhares de bolinhas coloridas que pertencem ao corpo dos personagens e viajam de uma cena para a outra.
 * `null` = sem WebGL 2 ou sem os arquivos: quem chama usa o palco de antes.
 */
export async function criarPalcoEmBolinhas(tela: HTMLCanvasElement, o: OpcoesDoPalcoEmBolinhas): Promise<Palco | null> {
  /* navegador sem descompressão (Safari antes do 16.4): quem chama usa o palco de antes */
  if (typeof DecompressionStream === 'undefined') return null;
  const contexto = tela.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!contexto) return null;
  const gl = contexto;

  const ligar = () => {
    const quad = gl.createVertexArray();
    gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const soltas = gl.createVertexArray();
    const bufSoltas = gl.createBuffer();
    gl.bindVertexArray(soltas);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufSoltas);
    gl.bufferData(gl.ARRAY_BUFFER, efeitos.dados.byteLength, gl.DYNAMIC_DRAW);
    for (const l of [0, 1]) {
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, l * 16);
    }
    gl.bindVertexArray(null);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return {
      quad,
      soltas,
      bufSoltas,
      viagem: gl.createVertexArray(),
      pontos: criarPrograma(gl, PONTOS),
      caminho: criarPrograma(gl, VIAGEM),
      papel: criarPrograma(gl, PAPEL),
      punhado: criarPrograma(gl, SOLTAS),
    };
  };
  const efeitos = criarEfeitos();
  let G: ReturnType<typeof ligar>;
  try {
    G = ligar();
  } catch (e) {
    console.warn(e);
    return null;
  }

  let vivo = true;
  let pedido = 0;
  let trecho: TrechoDaHistoria | null = null;
  let cena: CenaPronta | null = null;
  let viagem: Viagem | null = null;
  let trocas = 0;
  let andando = false;
  let livreAgora: EspacoLivre | null = null;
  let noiteAgora = false;
  let bolaAgora: Bola = 'fina';
  let destaque = [0.75, 0.23, 0.05];

  let t = 0;
  let fluxo = 1;
  let voz = 0;
  let clima = 0.35;
  let apagada = 1;
  let apagadaAlvo = 1;
  let pisca = 0;
  let proximaPiscada = 2;
  let fala = 0;
  /** x, y e zoom da câmera: `[lugar, velocidade]` de cada um. */
  const molas = new Float64Array([400, 0, 285, 0, ZOOM, 0]);
  const passoDaCamera = { xx: 1, xv: 0, vx: 0, vv: 1 };
  /** x, y, idade, força / tipo, parte, raio, duração. */
  const momentos = Array.from({ length: 4 }, () => ({ a: [0, 0, 9, 0] as Quatro, b: [3, 0, 0, 1] as Quatro }));
  const dedo = { x: 0, y: 0, f: 0, px: -1, py: -1, dentro: false };
  /** Aparelho que não dá conta: primeiro menos pontos na tela, depois bolinhas grandes (menos delas). */
  let nitidez = 1;
  let leve = innerWidth < 700;
  let parouEm = performance.now();
  let raf = 0;
  let antes = 0;

  const pintar = () => {
    destaque = rgb(o.cores().destaque);
  };
  pintar();

  /* ── arquivos ── */
  const arquivos = new Map<string, Promise<Pontos>>();
  const abrir = (nome: string, bola: Bola) => {
    const id = `${nome}-${bola}`;
    let p = arquivos.get(id);
    if (!p) {
      p = baixarPontos(`${o.pasta}pontos/${id}.pts`);
      p.catch(() => arquivos.delete(id));
      arquivos.set(id, p);
    }
    return p;
  };
  const fundos: Partial<Record<Bola, Pontos>> = {};
  const fundoSolto = (b: Bola) => (fundos[b] ??= fundoDosDesenhos(b === 'fina' ? 9 : 13));

  const montarEsqueleto = (nome: string): Esqueleto | null => {
    const def = CENAS[nome];
    if (!def || nome === 'porta') return null;
    const ps = def.ps.map((b) => ({ ...b }));
    prepararPecas(ps);
    const esq = criarEsqueleto(ps, { k: 1, cx: 0, cy: 0, y: 0 } as Parameters<typeof criarEsqueleto>[1], {
      cena: def.cena as undefined,
      parado: o.parado,
      clima: () => clima,
      voz: () => voz,
    });
    esq.passo(0);
    return esq;
  };

  /** Quantos desenhos por linha e em que tamanho: o arranjo que deixa os desenhos maiores no espaço que há. */
  function arrumar(lista: DesenhoDoTrecho[], livre: EspacoLivre | null): CenaPronta['soltos'] {
    const { k, alto, largo } = medidas(livre);
    const W = Math.min(largo / k, 860) * 0.94;
    const H = (alto / k) * 0.94;
    let melhor = { colunas: 1, s: 0 };
    for (let c = 1; c <= Math.min(3, lista.length); c++) {
      const s = Math.min(W / (c * 226), H / (Math.ceil(lista.length / c) * 214), lista.length === 1 ? 2.05 : 1.7);
      if (s > melhor.s * 1.02) melhor = { colunas: c, s };
    }
    const { colunas, s } = melhor;
    const linhas = Math.ceil(lista.length / colunas);
    const sobra = lista.length % colunas;
    return lista.map((d, i) => {
      const linha = Math.floor(i / colunas);
      const nela = linha === linhas - 1 && sobra ? sobra : colunas;
      return {
        d,
        escala: s * Math.min(d.escala ?? 1, 1.08),
        lugar: [400 + ((i % colunas) - (nela - 1) / 2) * 226 * s, 270 + (linha - (linhas - 1) / 2) * 214 * s],
      };
    });
  }

  const guardadas = new Map<string, Promise<CenaPronta>>();
  const comoFica = (tr: TrechoDaHistoria): { bola: Bola; noite: boolean } => ({
    bola: leve ? 'grande' : (tr.bola ?? bolaAgora),
    noite: tr.luz ? tr.luz === 'noite' : noiteAgora,
  });
  function montar(tr: TrechoDaHistoria, livre: EspacoLivre | null): Promise<CenaPronta> {
    const { bola, noite } = comoFica(tr);
    const soltos = tr.cena === 'desenhos';
    const chave = `${soltos ? JSON.stringify(tr.desenhos) : tr.cena}|${bola}|${noite}${soltos ? `|${innerWidth}x${innerHeight}|${livre?.topo}-${livre?.base}` : ''}`;
    const pronta = guardadas.get(chave);
    if (pronta) return pronta;
    const p = (async (): Promise<CenaPronta> => {
      const d = soltos ? SO_DESENHOS : DIRECAO[tr.cena];
      if (!d) throw new Error(`bolinhas: cena sem direção (${tr.cena})`);
      const arrumados = soltos ? arrumar(tr.desenhos ?? [], livre) : [];
      let pontos = await abrir(tr.cena, bola);
      if (soltos)
        pontos = juntarPontos([
          { de: fundoSolto(bola), faixa: 0 },
          ...arrumados.slice(0, CAMADAS - 1).map((a) => ({ de: pontos, faixa: a.d.d })),
        ]);
      return {
        chave,
        nome: tr.cena,
        pontos,
        d,
        esq: soltos ? null : montarEsqueleto(tr.cena),
        noite,
        luz: d.fechado ? 'fechado' : noite ? 'noite' : 'dia',
        fita: [],
        poses: new Float32Array(POSE * 4),
        ossos: null,
        placa: null,
        ordem: null,
        viagens: new Map(),
        tCena: 0,
        pulo: 0,
        soltos: arrumados,
        nasceu: [],
        saiu: [],
        livre,
      };
    })();
    guardadas.set(chave, p);
    p.catch(() => guardadas.delete(chave));
    if (guardadas.size > CENAS_GUARDADAS) {
      const [velha, q] = guardadas.entries().next().value as [string, Promise<CenaPronta>];
      guardadas.delete(velha);
      void q.then((c) => c !== cena && c !== viagem?.de && c !== viagem?.para && soltarDaPlaca(c)).catch(() => {});
    }
    return p;
  }

  /* ── placa de vídeo ── */
  const ler = (primeiro: number) =>
    (
      [
        [2, gl.FLOAT, false, 0],
        [4, gl.UNSIGNED_BYTE, true, 8],
        [2, gl.UNSIGNED_BYTE, false, 12],
        [2, gl.BYTE, true, 14],
        [4, gl.FLOAT, false, 16],
        [1, gl.FLOAT, false, 32],
      ] as const
    ).forEach(([quantos, tipo, normal, onde], i) => {
      gl.enableVertexAttribArray(primeiro + i);
      gl.vertexAttribPointer(primeiro + i, quantos, tipo, normal, PASSO, onde);
    });
  const guardarNaPlaca = (dados: Uint8Array) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, dados, gl.STATIC_DRAW);
    return b;
  };
  function naPlaca(c: CenaPronta): NaPlaca {
    if (c.placa) return c.placa;
    const desenho = gl.createVertexArray();
    gl.bindVertexArray(desenho);
    const buf = guardarNaPlaca(c.pontos.dados);
    ler(0);
    gl.bindVertexArray(null);
    return (c.placa = { desenho, buf });
  }
  function bufferDaViagem(c: CenaPronta, m: number): WebGLBuffer {
    let b = c.viagens.get(m);
    if (!b) {
      c.ordem ??= ordemDaViagem(c.pontos);
      b = guardarNaPlaca(paraViagem(c.pontos, c.ordem, m));
      c.viagens.set(m, b);
    }
    return b;
  }
  function soltarDaPlaca(c: CenaPronta) {
    if (c.placa) {
      gl.deleteVertexArray(c.placa.desenho);
      gl.deleteBuffer(c.placa.buf);
    }
    for (const b of c.viagens.values()) gl.deleteBuffer(b);
    if (c.ossos) gl.deleteTexture(c.ossos);
    c.placa = c.ossos = null;
    c.viagens.clear();
  }
  function lembrar(c: CenaPronta) {
    if (!c.esq) return;
    const velha = c.fita.length > 30 ? c.fita.pop() : undefined;
    const q = velha ?? { t: 0, o: new Float32Array(POSE) };
    q.t = t;
    q.o.set(c.esq.o);
    c.fita.unshift(q);
  }
  function subirOssos(c: CenaPronta | null, unidade: number) {
    gl.activeTexture(gl.TEXTURE0 + unidade);
    if (!c) return;
    if (!c.ossos) {
      c.ossos = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, c.ossos);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, PECAS, ALTO_DA_TABELA, 0, gl.RGBA, gl.FLOAT, c.poses);
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST);
    } else gl.bindTexture(gl.TEXTURE_2D, c.ossos);
    if (!c.esq) return;
    c.poses.set(c.esq.o, 0);
    for (let h = 1; h < 4; h++) {
      const quando = t - h * PASSADO;
      let i = 0;
      while (i < c.fita.length - 1 && c.fita[i].t > quando) i++;
      const a = c.fita[Math.max(0, i - 1)];
      const b = c.fita[i];
      if (!b) {
        c.poses.set(c.esq.o, h * POSE);
        continue;
      }
      const k = a.t > b.t ? limita(0, 1, (a.t - quando) / (a.t - b.t)) : 0;
      for (let j = 0, d = h * POSE; j < POSE; j++) c.poses[d + j] = a.o[j] + (b.o[j] - a.o[j]) * k;
    }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PECAS, ALTO_DA_TABELA, gl.RGBA, gl.FLOAT, c.poses);
  }

  /* ── a câmera ── */
  /** O espaço que a cena tem acima do texto (ou da folha aberta) e quantos pontos do CSS vale um ponto da cena. */
  function medidas(vago: EspacoLivre | null, [cabeW, cabeH] = SO_DESENHOS.cabe) {
    const W = innerWidth;
    const H = innerHeight;
    const pequena = W < 760;
    const letra = limita(23, 38, W * 0.025);
    const texto = pequena ? letra * 5.1 + 82 : letra * 2.56 + 62;
    const topo = vago ? vago.topo : pequena ? 96 : 0;
    const base = vago ? vago.base : Math.max(topo + H * 0.36, H - texto - (pequena ? 128 : 92));
    const alto = Math.max(90, base - topo);
    const k = Math.min(alto / cabeH, W / cabeW);
    return { k, alto, largo: W, meio: topo + alto / 2, base };
  }
  function quadroDe(c: CenaPronta, zoomExtra = 1): Quadro {
    const { k, meio, base } = medidas(c.livre, c.d.cabe);
    const [W, H] = [innerWidth, innerHeight];
    const soltos = c.nome === 'desenhos';
    const respira = o.parado ? 0 : 1;
    const cam: Quatro = [
      (soltos ? 0 : molas[0] - 400) + respira * 5 * Math.sin(t * 0.23),
      (soltos ? 0 : molas[2] - c.d.cy) + respira * 3 * Math.sin(t * 0.31 + 1),
      (soltos ? 1 + 0.03 * suave(0, 8, c.tCena) : molas[4]) * zoomExtra,
      respira * 0.006 * Math.sin(t * 0.17),
    ];
    const ecra: Quatro = [W / 2 / k, H / 2 / k, 0, 1 - (2 * meio) / H];
    const v = vida(c);
    const luz = (!c.noite || c.d.fechado ? c.d.luz : (c.d.luzDaNoite ?? c.d.luz)).slice() as Quatro;
    if (c.d.luzEm) [luz[0], luz[1]] = c.d.luzEm(v);
    const chama = o.parado ? 0.95 : 0.92 + 0.08 * Math.sin(t * 13) * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 3.1);
    if (c.noite || c.d.fechado) luz[3] *= chama;
    /* até onde há cenário, na medida da tela */
    const [x0, x1] = c.d.largo ?? LARGO;
    const naTela = (x: number) => ((x - 400 - cam[0]) * cam[2]) / ecra[0];
    const [y0, y1] = c.d.alto ?? ALTO;
    const deAlto = (y: number) => 1 - (2 * meio) / H - ((y - c.d.cy - cam[1]) * cam[2]) / ecra[1];
    /* embaixo a cena acaba onde o texto começa, ou antes, se o cenário for menor que o espaço */
    const chao = Math.max(-1, 1 - (2 * (base + 26)) / H - 0.1, deAlto(y1));
    return {
      cam,
      ecra,
      borda: [
        naTela(x0) > -1 ? naTela(x0) : -3,
        naTela(x1) < 1 ? naTela(x1) : 3,
        chao,
        deAlto(y0) < 1 ? deAlto(y0) : 3,
      ],
      centro: [400, c.d.cy],
      luz,
      corLuz: c.noite || c.d.fechado ? [1, 0.74, 0.44] : [1, 0.95, 0.8],
      ambiente: soltos ? [0.66, 0.7, 0.86] : c.d.fechado ? [0.34, 0.32, 0.45] : [0.27, 0.34, 0.54],
      jeito: [c.noite ? 1 : 0, c.d.fechado ? 1 : 0, k * (tela.width / W), c.d.raios ? 1 : 0],
      k,
    };
  }
  /** Um ponto da cena na tela, de -1 a 1. */
  function projetar(x: number, y: number, q: Quadro): [number, number] {
    const [a, b] = [x - q.centro[0] - q.cam[0], y - q.centro[1] - q.cam[1]];
    const [C, S] = [Math.cos(q.cam[3]), Math.sin(q.cam[3])];
    return [
      ((C * a - S * b) * q.cam[2]) / q.ecra[0] + q.ecra[2],
      (-(S * a + C * b) * q.cam[2]) / q.ecra[1] + q.ecra[3],
    ];
  }
  /** Um ponto da janela (px) na cena. */
  function naCena(px: number, py: number, q: Quadro): [number, number] {
    const x = (((px / innerWidth) * 2 - 1 - q.ecra[2]) * q.ecra[0]) / q.cam[2];
    const y = (-(1 - (py / innerHeight) * 2 - q.ecra[3]) * q.ecra[1]) / q.cam[2];
    const [C, S] = [Math.cos(q.cam[3]), Math.sin(q.cam[3])];
    return [C * x + S * y + q.centro[0] + q.cam[0], -S * x + C * y + q.centro[1] + q.cam[1]];
  }

  /* ── desenhar ── */
  const vida = (c: CenaPronta) => ({ t, tCena: o.parado ? 99 : c.tCena, esq: c.esq, pulo: c.pulo, zoom: molas[4] });
  function camadasDe(c: CenaPronta): Camada[] {
    if (c.nome !== 'desenhos') return c.d.camadas(vida(c));
    const L = [novaCamada(0, { prof: -2, tapa: false })];
    c.soltos.slice(0, CAMADAS - 1).forEach(({ d, lugar: [x, y], escala }, i) => {
      const nasceu = c.nasceu[i];
      const saiu = c.saiu[i];
      const idade = nasceu == null ? -1 : c.tCena - nasceu;
      const indo = saiu == null ? 0 : c.tCena - saiu;
      const junta = idade < 0 ? 0 : o.parado ? 1 : Math.min(1, idade / 0.85);
      /* chega, passa do tamanho e assenta, estica e amassa sem mudar de volume; para ir embora sobe e se apaga */
      const salto = idade < 0 || o.parado ? 1 : 1 + 0.12 * Math.exp(-3.6 * idade) * Math.sin(9 * idade);
      const some = o.parado ? (indo > 0 ? 1 : 0) : suave(0.1, 0.7, indo);
      const boia = o.parado ? 0 : 6 * Math.sin(t * 1.4 + i * 1.7);
      L.push(
        novaCamada(1 + i, {
          pv: [0, 0],
          loc: [
            x,
            y + boia - 90 * some * some,
            escala * salto,
            (d.vira ? Math.PI : 0) + (o.parado ? 0 : 0.03 * Math.sin(t * 1.1 + i * 1.3)),
          ],
          prof: 0.3,
          org: [x, y + 40 * escala, junta, 1 - some],
        }),
      );
    });
    return L;
  }
  const tabelas = {
    loc: new Float32Array(CAMADAS * 8),
    pv: new Float32Array(CAMADAS * 8),
    rola: new Float32Array(CAMADAS * 8),
    org: new Float32Array(CAMADAS * 8),
    base: new Float32Array(CAMADAS * 4),
  };
  function anotar(c: Camada, s: number) {
    const i = c.l + s * CAMADAS;
    tabelas.loc.set(c.loc, i * 4);
    tabelas.pv.set([c.pv[0], c.pv[1], c.prof, c.quer], i * 4);
    tabelas.rola.set(c.rola, i * 4);
    tabelas.org.set(c.org, i * 4);
    tabelas.base.set(c.base, i * 2);
  }
  /** O que vale para o quadro inteiro. `a` é a cena que está (ou sai); `b`, a que chega. */
  function comum(c: CenaPronta | null, a: Quadro, b: Quadro) {
    const olhos = c?.d.olhos ?? [];
    return {
      BN0: 6,
      BN1: 7,
      tp: t,
      atraso: o.parado ? 0 : 1,
      vivo: o.parado ? 0 : fluxo,
      voz: o.parado ? 0 : voz,
      apagada,
      cam: [...a.cam, ...b.cam],
      ecra: [...a.ecra, ...b.ecra],
      borda: [...a.borda, ...b.borda],
      centro: [...a.centro, ...b.centro],
      luz: [...a.luz, ...b.luz],
      corLuz: [...a.corLuz, ...b.corLuz],
      ambiente: [...a.ambiente, ...b.ambiente],
      jeito: [...a.jeito, ...b.jeito],
      olhoA: olhos[0] ?? NADA,
      olhoB: olhos[1] ?? NADA,
      boca: c?.d.boca ?? [0, 0, 0],
      pisca,
      fala,
      mom: momentos.flatMap((m) => m.a),
      momT: momentos.flatMap((m) => m.b),
      dedo: [dedo.x, dedo.y, dedo.f],
      feixe: c?.d.raios ?? NADA,
      destaque,
      ...tabelas,
    };
  }
  function espalhar(n: number, q: Quadro) {
    if (!n) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, G.bufSoltas);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, efeitos.dados, 0, n * 8);
    G.punhado.usa();
    G.punhado.poe({ cam: q.cam, ecra: q.ecra, borda: q.borda, centro: q.centro, px: q.jeito[2] });
    gl.bindVertexArray(G.soltas);
    gl.drawArrays(gl.POINTS, 0, n);
  }
  /** Desenha a cena, camada por camada. `sombra` abaixo de 1 é só a sombra de papel, para a viagem começar e acabar macia.
   * `copias` desenha só as repetições do cenário (o chão que segue para os lados), que não viajam: elas se acendem no lugar. */
  function pintarCena(c: CenaPronta, q: Quadro, sombra?: number, copias?: number) {
    const P = PAPEL_DA_CENA[c.luz];
    const papelC = mistura(rgb(P.alto), rgb(P.baixo), 0.5).map((v) => v * apagada);
    const geral = comum(c, q, q);
    subirOssos(c, 6);
    if (c.nome === 'c1' && sombra === undefined && copias === undefined)
      espalhar(efeitos.sombra(400, 453, 178, 17, c.noite), q);
    for (const l of camadasDe(c)) {
      if (copias !== undefined) {
        if (!l.copia || l.outra) continue;
        l.org[3] *= copias;
      }
      let dona = c;
      if (l.outra) {
        if (!coelho || sombra !== undefined) continue;
        dona = coelho;
      }
      const faixa = dona.pontos.faixas[l.l];
      if (!faixa?.[1] || l.org[3] <= 0 || (sombra !== undefined && !l.tapa)) continue;
      if (c.nome === 'c3' && l.l === 7 && sombra === undefined && !o.parado)
        espalhar(efeitos.halo(q.luz[0], q.luz[1], t, 118), q);
      anotar(l, 0);
      G.pontos.usa();
      if (dona !== c) subirOssos(dona, 6);
      gl.bindVertexArray(naPlaca(dona).desenho);
      G.pontos.poe({ ...geral, papelC, tinge: P.tinge, foco: l.foco, desloc: [l.desl, 0], papel: sombra ?? 1 });
      if (l.tapa) gl.drawArrays(gl.POINTS, faixa[0], faixa[1]);
      if (sombra === undefined) {
        G.pontos.poe({ papel: 0 });
        gl.drawArrays(gl.POINTS, faixa[0], faixa[1]);
      }
      if (dona !== c) subirOssos(c, 6);
    }
  }
  function pintarPapel(a: Luz, b: Luz, k: number, base: number, furo: readonly number[] = [0, 0, 0]) {
    const [A, B] = [PAPEL_DA_CENA[a], PAPEL_DA_CENA[b]];
    gl.bindVertexArray(G.quad);
    G.papel.usa();
    G.papel.poe({
      alto: rgb(A.alto),
      baixo: rgb(A.baixo),
      altoB: rgb(B.alto),
      baixoB: rgb(B.baixo),
      k,
      furo,
      asp: innerWidth / innerHeight,
      chao: 1 - (2 * base) / innerHeight,
    });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function desenhar() {
    if (!cena) return;
    gl.viewport(0, 0, tela.width, tela.height);
    const base = medidas(cena.livre).base;
    if (!viagem) {
      const q = quadroDe(cena);
      pintarPapel(cena.luz, cena.luz, 0, base);
      if (!o.parado) espalhar(efeitos.escrever(cena.nome, t, cena.noite || !!cena.d.fechado, true), q);
      pintarCena(cena, q);
      if (!o.parado) espalhar(efeitos.escrever(cena.nome, t, cena.noite || !!cena.d.fechado, false), q);
      moverAlvos(q);
      return;
    }
    const { de, para, modo, k, alvo } = viagem;
    const qb = quadroDe(para);
    const qa = de ? quadroDe(de, modo === 1 ? 1 + 0.9 * k : 1) : qb;
    const centro = projetar(alvo[0], alvo[1], modo === 1 ? qa : qb);
    pintarPapel(
      (de ?? para).luz,
      para.luz,
      suave(0.25, 0.75, k),
      base,
      modo === 1 ? [...centro, 0.02 + 4.6 * suave(0.12, 0.78, k) ** 1.7] : undefined,
    );
    if (de && k < 0.4) pintarCena(de, qa, undefined, 1 - suave(0, 0.36, k));
    if (k > 0.45) pintarCena(para, qb, undefined, suave(0.45, 0.95, k));
    if (de && k < 0.22) pintarCena(de, qa, 1 - suave(0, 0.2, k));
    if (k > 0.8) pintarCena(para, qb, suave(0.8, 1, k));
    if (de) for (const l of camadasDe(de)) if (!l.copia) anotar(l, 0);
    for (const l of camadasDe(para)) if (!l.copia) anotar(l, 1);
    const m = tamanhoDaViagem(de?.pontos.n ?? 0, para.pontos.n);
    const chega = bufferDaViagem(para, m);
    const sai = de ? bufferDaViagem(de, m) : chega;
    subirOssos(de ?? para, 6);
    subirOssos(para, 7);
    G.caminho.usa();
    gl.bindVertexArray(G.viagem);
    gl.bindBuffer(gl.ARRAY_BUFFER, sai);
    ler(0);
    gl.bindBuffer(gl.ARRAY_BUFFER, chega);
    ler(6);
    G.caminho.poe({
      ...comum(de, qa, qb),
      desloc: [0, 0],
      k,
      modo,
      alvo: centro,
      onda: Math.max(0.16, voz),
      corOnda: para.luz === 'dia' ? [0.12, 0.11, 0.1] : [0.9, 0.88, 0.82],
    });
    gl.drawArrays(gl.POINTS, 0, m);
    moverAlvos(qb);
  }

  function moverAlvos(q: Quadro) {
    if (!o.aoMoverAlvos || trecho?.interacao?.tipo !== 'tocar' || !cena?.soltos.length) return;
    const c = cena;
    o.aoMoverAlvos(
      c.soltos.map(({ lugar, escala }, i) => {
        const [x, y] = projetar(lugar[0], lugar[1], q);
        return {
          x: (x + 1) / 2,
          y: (1 - y) / 2,
          lado: Math.max(64, 196 * escala * q.k * q.cam[2]) / innerWidth,
          visivel: c.nasceu[i] != null && !viagem,
        };
      }),
    );
  }

  /* ── o tempo ── */
  /** O coelho do campo, para passar correndo na cena da toca. */
  let coelho: CenaPronta | null = null;
  function passar(c: CenaPronta, dt: number) {
    c.tCena += dt * fluxo;
    if (!c.esq) return 0;
    const era = c.esq.dist;
    c.esq.vai = andando ? 1 : 0;
    c.esq.rit = c === coelho ? 0.7 : (trecho?.ritmo ?? 0);
    c.esq.passo(dt);
    if (c.nome === 'c3') c.esq.dist += dt * (110 + 190 * c.esq.ritA) * fluxo;
    lembrar(c);
    return c.esq.dist - era;
  }
  function andar(dt: number) {
    t += dt * fluxo;
    voz += (o.volume() - voz) * (1 - Math.exp(-dt * 16));
    apagada += (apagadaAlvo - apagada) * (1 - Math.exp(-dt * 3));
    proximaPiscada -= dt;
    if (proximaPiscada < -0.2) proximaPiscada = 1.8 + Math.random() * 3.4;
    pisca = proximaPiscada < 0 ? Math.sin(limita(0, 1, -proximaPiscada / 0.2) * Math.PI) : 0;
    /* quem fala em voz alta é o texto entre aspas */
    const falando = andando && !!trecho && /^[“"]/.test(trecho.en);
    fala += ((falando ? Math.min(1, voz * 1.5) : 0) - fala) * (1 - Math.exp(-dt * 18));
    for (const m of momentos) m.a[2] += dt;
    if (viagem) {
      viagem.k = Math.min(1, viagem.k + dt / viagem.dura);
      if (viagem.de && viagem.de !== cena) passar(viagem.de, dt);
      if (viagem.k >= 1) viagem = null;
    }
    if (!cena) return;
    const andou = passar(cena, dt);
    if (cena.pulo && coelho) passar(coelho, dt);
    const q = quadroDe(cena);
    if (!o.parado)
      efeitos.viver({
        cena: cena.nome,
        dt: dt * fluxo,
        t,
        noite: cena.noite,
        andou: cena.nome === 'c1' ? andou : 0,
        fase: cena.esq?.fase ?? 0,
        corre: cena.esq?.ritA ?? 0,
        luz: q.luz,
      });
    /* a câmera chega perto do que está sendo contado, sem pressa, e volta */
    const foco = andando && !o.parado ? trecho?.foco : undefined;
    const alvo = foco
      ? [400 + (foco[0] - 400) * 0.72, cena.d.cy + (foco[1] - cena.d.cy) * 0.72, ZOOM * (foco[2] ?? 1.2)]
      : [400, cena.d.cy, ZOOM];
    /* Chegar perto não pode cortar a cabeça de ninguém: embaixo cabe perder um pouco, em cima quase nada. */
    if (foco && cena.d.presa) {
      const { k: ponto, alto, largo } = medidas(cena.livre, cena.d.cabe);
      const [cabeW, cabeH] = cena.d.cabe;
      const sobraY = Math.max(0, cabeH - alto / ponto / alvo[2]) / 2;
      const sobraX = Math.max(0, cabeW - largo / ponto / alvo[2]) / 2 + 50;
      alvo[0] = limita(400 - sobraX, 400 + sobraX, alvo[0]);
      alvo[1] = limita(cena.d.cy - sobraY - 6, cena.d.cy - sobraY + 34, alvo[1]);
    }
    if (o.parado) alvo.forEach((v, i) => (molas[i * 2] = v));
    else {
      passoDaMola(MOLA_DA_CAMERA, 1, dt, passoDaCamera);
      alvo.forEach((v, i) => andaMola(molas, i * 2, v, passoDaCamera));
    }
    const k = 1 - Math.exp(-dt * 14);
    if (dedo.px >= 0) {
      const [x, y] = naCena(dedo.px, dedo.py, q);
      if (dedo.f < 0.02) [dedo.x, dedo.y] = [x, y];
      dedo.x += (x - dedo.x) * k;
      dedo.y += (y - dedo.y) * k;
    }
    dedo.f += ((dedo.dentro && !o.parado ? 1 : 0) - dedo.f) * (1 - Math.exp(-dt * (dedo.dentro ? 10 : 4)));
  }

  function medir() {
    /* passar de uns 2,3 milhões de pontos não melhora o desenho e pesa */
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const teto = Math.sqrt(2.3e6 / (innerWidth * innerHeight * dpr * dpr));
    const k = dpr * Math.min(1, teto) * nitidez;
    tela.width = Math.max(1, Math.round(innerWidth * k));
    tela.height = Math.max(1, Math.round(innerHeight * k));
  }

  /* ── o ritmo: mede se o aparelho dá conta, descansa na pausa e dorme quando nada se mexe ── */
  let soma = 0;
  let quadros = 0;
  function vigiar(dt: number) {
    if (viagem?.k === 0 || dt > 0.2) return;
    soma += dt;
    if (++quadros < 50) return;
    const media = soma / quadros;
    soma = quadros = 0;
    if (media < 0.024) return;
    if (nitidez > 0.6 && (devicePixelRatio || 1) * nitidez > 1.1) {
      nitidez *= 0.8;
      medir();
    } else leve = true;
  }
  let par = false;
  function quadro(agora: number) {
    raf = 0;
    if (!vivo) return;
    const parado = agora - parouEm;
    if ((andando && !o.parado) || viagem || dedo.f > 0.03 || Math.abs(apagada - apagadaAlvo) > 0.01) parouEm = agora;
    if (parado > DORME_DEPOIS_DE || (o.parado && parado > 400)) return;
    raf = requestAnimationFrame(quadro);
    fluxo += ((andando ? 1 : 0) - fluxo) * (1 - Math.exp(-Math.min(0.05, (agora - antes) / 1000) * 2.6));
    par = !par;
    if (parado > 600 && par) return;
    const dt = (agora - antes) / 1000;
    antes = agora;
    if (parado < 600) vigiar(dt);
    andar(Math.min(0.05, dt));
    if (!gl.isContextLost()) desenhar();
  }
  const acorda = () => {
    parouEm = performance.now();
    if (raf || !vivo) return;
    antes = performance.now() - 16;
    raf = requestAnimationFrame(quadro);
  };

  /* ── o que o texto pede ── */
  function momento(tipo: number, x: number, y: number, forca: number, parte: number, raio: number, dura: number) {
    if (o.parado) return;
    momentos.sort((a, b) => b.a[2] - a.a[2]);
    momentos[0] = { a: [x, y, 0, forca], b: [tipo, parte, raio, dura] };
  }
  function momentoDoTexto(m: MomentoForte) {
    if (!cena || viagem) return;
    const x = m.x ?? 400;
    const y = m.y ?? cena.d.cy;
    momento(
      m.tipo,
      x,
      y,
      m.forca,
      m.parte ?? 0.3,
      110 * (m.raio ?? 1.6),
      m.dura ?? (m.tipo === 4 ? 2.6 : m.tipo === 2 ? 1.5 : 1.7),
    );
    if (m.tipo === 1 && m.forca > 0.5) efeitos.faiscas(x, y, 9, 50 * m.forca);
    if (cena.nome === 'c2' && m.tipo === 2) {
      if (coelho && !cena.pulo) {
        cena.pulo = t;
        coelho.esq?.zera();
      } else efeitos.folhas(x, y, 14);
    }
  }

  async function mostrar(tr: TrechoDaHistoria, { muda, primeira, ms, livre }: OpcoesDaCena): Promise<void> {
    const eu = ++pedido;
    trecho = tr;
    andando = true;
    clima = tr.clima ?? 0.35;
    apagadaAlvo = 1;
    livreAgora = livre ?? null;
    const { bola, noite } = comoFica(tr);
    if (!muda && cena && cena.noite === noite && (leve || bola === bolaAgora || !tr.bola)) return;
    let nova: CenaPronta;
    try {
      nova = await montar(tr, livreAgora);
      if (tr.cena === 'c2' && !coelho) coelho = await montar({ ...tr, cena: 'c1' }, null).catch(() => null);
    } catch {
      return; /* o arquivo não abriu: fica a cena de antes; o texto e a voz seguem */
    }
    if (!vivo || eu !== pedido) return;
    noiteAgora = noite;
    if (!leve) bolaAgora = bola;
    nova.livre = livreAgora;
    const soltos = tr.cena === 'desenhos';
    const mesmoLugar = cena?.nome === nova.nome && !soltos;
    if (soltos || primeira || !nova.esq?.t) {
      nova.tCena = 0;
      nova.pulo = 0;
      nova.fita.length = 0;
      nova.esq?.zera();
      nova.esq?.passo(0);
    }
    if (tr.cena === 'porta' && !primeira) nova.tCena = 99;
    if (mesmoLugar && cena?.esq && nova.esq) {
      /* a mesma cena em outra luz ou outro tamanho de bolinha: o movimento continua de onde estava */
      nova.esq.t = cena.esq.t;
      nova.esq.dist = cena.esq.dist;
      nova.esq.fase = cena.esq.fase;
      nova.esq.passo(0);
    }
    if (soltos) {
      const lista = tr.desenhos ?? [];
      const nenhumNasceu = lista.every((d) => d.palavra >= 0 || d.palavra === -2);
      nova.nasceu = lista.map((d, i) =>
        d.some || d.palavra === -1 || (!i && nenhumNasceu && !tr.escondido) ? -9 : null,
      );
      nova.saiu = [];
    }
    const de = viagem && viagem.k < 0.5 ? viagem.de : cena;
    const [modo, dura] = !de
      ? [2, 2.4]
      : mesmoLugar
        ? [4, 1.3]
        : soltos
          ? ENTRE_DESENHOS[trocas++ % 3]
          : primeira
            ? (nova.d.chega ?? CHEGADAS[tr.cena] ?? [trocas++ % 2 ? 3 : 0, 1.6])
            : [0, 1.35];
    /* a queda e a portinha engolem a cena por um ponto dela: o buraco da toca, a fechadura */
    const alvo: [number, number] =
      modo === 1
        ? de?.nome === 'c2'
          ? [598, 318]
          : [400, 290]
        : tr.foco
          ? [tr.foco[0], tr.foco[1]]
          : [400, nova.d.cy];
    if (!soltos && !mesmoLugar) {
      molas.set([400, 0, nova.d.cy, 0, ZOOM, 0]);
      efeitos.limpar();
    }
    cena = nova;
    if (de !== nova)
      viagem =
        o.parado || de === nova
          ? null
          : { de, para: nova, modo, alvo, dura: ms ? Math.max(dura, ms / 1000) : dura, k: 0 };
    if (viagem) naPlaca(nova);
    const P = PAPEL_DA_CENA[nova.luz];
    o.aoMudarOTom?.({ noite: nova.luz !== 'dia', papel: P.baixo });
    acorda();
  }

  /* ── o ponteiro empurra as bolinhas ── */
  const mover = (e: PointerEvent) => {
    dedo.px = e.clientX;
    dedo.py = e.clientY;
    dedo.dentro = true;
    acorda();
  };
  const sair = () => {
    dedo.dentro = false;
  };
  const soltar = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') dedo.dentro = false;
  };
  const tocar = (e: PointerEvent) => {
    if (cena) momento(3, ...naCena(e.clientX, e.clientY, quadroDe(cena)), 1.4, 0, 0, 1.6);
    acorda();
  };
  const perdeu = (e: Event) => e.preventDefault();
  /** A placa de vídeo caiu e voltou: o que era dela se refaz; as cenas continuam na memória. */
  const voltou = () => {
    try {
      G = ligar();
    } catch {
      return;
    }
    for (const p of guardadas.values())
      void p
        .then((c) => {
          c.placa = c.ossos = null;
          c.viagens.clear();
        })
        .catch(() => {});
    acorda();
  };
  tela.addEventListener('pointermove', mover);
  tela.addEventListener('pointerdown', tocar);
  tela.addEventListener('pointerleave', sair);
  tela.addEventListener('pointerup', soltar);
  tela.addEventListener('pointercancel', sair);
  tela.addEventListener('webglcontextlost', perdeu);
  tela.addEventListener('webglcontextrestored', voltou);
  medir();

  const acordado =
    <A extends unknown[], R>(f: (...a: A) => R) =>
    (...a: A): R => {
      acorda();
      return f(...a);
    };
  const noMeio = (): [number, number] => [400, cena?.d.cy ?? 270];
  return {
    mostrar: acordado(mostrar),
    /** Baixa e organiza a cena seguinte enquanto esta ainda está sendo contada: a troca não espera nada. */
    preparar: (tr: TrechoDaHistoria) =>
      void montar(tr, null)
        .then((c) => {
          c.ordem ??= ordemDaViagem(c.pontos);
          return new Promise<void>((ok) => setTimeout(ok, 60)).then(() => {
            if (!vivo || gl.isContextLost()) return;
            naPlaca(c);
            const m = tamanhoDaViagem(cena?.pontos.n ?? 0, c.pontos.n);
            bufferDaViagem(c, m);
            if (cena) bufferDaViagem(cena, m);
          });
        })
        .catch(() => {}),
    palavra: acordado((n: number) => {
      if (!trecho || !cena) return;
      const c = cena;
      trecho.desenhos?.forEach((d, i) => {
        if (d.palavra !== n) return;
        if (d.some) c.saiu[i] = c.tCena;
        else c.nasceu[i] ??= c.tCena;
      });
      if (trecho.escurece === n) apagadaAlvo = 0.2;
      const m = trecho.momentos?.find((q) => q.palavra === n);
      if (m) momentoDoTexto(m);
    }),
    ritmo: acordado((anda: boolean) => {
      andando = anda;
    }),
    reagir: acordado((acertou: boolean, seguidas = 1) => {
      if (!cena) return;
      cena.nasceu[0] ??= cena.tCena;
      const [x, y] = noMeio();
      if (!acertou) momento(4, x, y, 0.8, 1, 260, 2);
      else {
        momento(1, x, y, 0.8 + 0.12 * Math.min(4, seguidas), 0.35, 230, 1.6);
        if (!o.parado) efeitos.faiscas(x, y, 12 + 2 * Math.min(6, seguidas), 90);
      }
    }),
    festejar: acordado(() => {
      const [x, y] = noMeio();
      momento(1, x, y, 1.3, 0.5, 300, 2.2);
      if (!o.parado) efeitos.faiscas(x, y, 26, 130);
    }),
    saltarEm: acordado((px: number, py: number) => {
      if (!cena || o.parado) return;
      const [x, y] = naCena(px, py, quadroDe(cena));
      momento(1, x, y, 1, 0.45, 110, 1.5);
      efeitos.faiscas(x, y, 14, 60);
    }),
    baguncar: acordado(() => {
      const [x, y] = noMeio();
      momento(2, x, y, 1, 1, 620, 2.4);
      momento(5, x, y, 1, 0.6, 620, 2.2);
    }),
    pintar: acordado(pintar),
    medir: acordado(medir),
    encerrar() {
      vivo = false;
      cancelAnimationFrame(raf);
      tela.removeEventListener('pointermove', mover);
      tela.removeEventListener('pointerdown', tocar);
      tela.removeEventListener('pointerleave', sair);
      tela.removeEventListener('pointerup', soltar);
      tela.removeEventListener('pointercancel', sair);
      tela.removeEventListener('webglcontextlost', perdeu);
      tela.removeEventListener('webglcontextrestored', voltou);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
