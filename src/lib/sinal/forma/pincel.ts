import { type Parte, SOMBRA_DO_PONTO, sombraDoPar } from './sombra';

const VARIAVEIS = [
  'R',
  'B',
  'F',
  't',
  'e',
  'D',
  'vz',
  'claro',
  'pu',
  'op',
  'J',
  'M',
  'Q',
  'ink',
  'ac',
  'ra',
  'L',
  'mao',
] as const;
type Lugares = Record<(typeof VARIAVEIS)[number], WebGLUniformLocation | null>;
export type Rgb = readonly [number, number, number];

/** O que muda a cada quadro. Tamanhos em pixels de CSS. */
export interface Quadro {
  w: number;
  h: number;
  dpr: number;
  t: number;
  /** 0 = na forma de onde se sai, 1 = na de chegada. */
  e: number;
  /** A voz de agora. */
  voz: number;
  claro: boolean;
  /** O gesto do acerto ou do erro: 0 = nenhum, até 1. */
  gesto: number;
  qual: number;
  forca: number;
  viagem: number;
  repouso: number;
  cores: readonly [Rgb, Rgb, Rgb];
  x: number;
  y: number;
  escala: number;
  mw: number;
  mh: number;
  mao: Rgb;
  grao: number;
  /** Se cada uma das duas nuvens guardadas respira (gráfico não). */
  vivas: readonly [number, number];
  quantos: number;
}

/** Os programas de placa ficam guardados: ir e voltar entre duas telas não compila nada de novo. */
const GUARDADOS = 24;

/** Quem fala com a placa de vídeo. `null` = sem WebGL 2. */
export function criarPincel(cv: HTMLCanvasElement, graos: number) {
  const gl = cv.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  const sombra = (tipo: number, texto: string) => {
    const s = gl.createShader(tipo) as WebGLShader;
    gl.shaderSource(s, texto);
    gl.compileShader(s);
    return s;
  };
  const doPonto = sombra(gl.FRAGMENT_SHADER, SOMBRA_DO_PONTO);
  const feitos = new Map<string, { p: WebGLProgram; u: Lugares }>();
  let atual: Lugares | null = null;

  const memoria = (lugar: number, dados: Float32Array, uso: number) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, dados, uso);
    gl.enableVertexAttribArray(lugar);
    gl.vertexAttribPointer(lugar, 4, gl.FLOAT, false, 0, 0);
    return b;
  };
  const sorteios = new Float32Array(graos * 4);
  for (let i = 0; i < sorteios.length; i++) sorteios[i] = Math.random();
  memoria(0, sorteios, gl.STATIC_DRAW);
  const vazia = new Float32Array(graos * 4);
  const nuvens = [memoria(1, vazia, gl.DYNAMIC_DRAW), memoria(2, vazia, gl.DYNAMIC_DRAW)] as const;

  return {
    guardar(qual: 0 | 1, pontos: Float32Array) {
      gl.bindBuffer(gl.ARRAY_BUFFER, nuvens[qual]);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pontos);
    },
    /** Escolhe o par de formas. `false` = esta placa não aceitou o programa. */
    usar(de: Parte, para: Parte): boolean {
      const chave = `${de.chave}>${para.chave}`;
      let f = feitos.get(chave);
      if (!f) {
        const p = gl.createProgram() as WebGLProgram;
        const v = sombra(gl.VERTEX_SHADER, sombraDoPar(de, para));
        gl.attachShader(p, v);
        gl.attachShader(p, doPonto);
        gl.linkProgram(p);
        gl.deleteShader(v);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
          gl.deleteProgram(p);
          return false;
        }
        f = { p, u: Object.fromEntries(VARIAVEIS.map((n) => [n, gl.getUniformLocation(p, n)])) as Lugares };
        const [velho] = feitos.size >= GUARDADOS ? feitos : [];
        if (velho) {
          gl.deleteProgram(velho[1].p);
          feitos.delete(velho[0]);
        }
      } else feitos.delete(chave);
      feitos.set(chave, f);
      gl.useProgram(f.p);
      atual = f.u;
      return true;
    },
    limpar() {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    pintar(q: Quadro) {
      const u = atual;
      if (!u) return;
      const W = Math.round(q.w * q.dpr);
      const H = Math.round(q.h * q.dpr);
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      /* no escuro a luz soma; no claro a tinta cobre */
      gl.blendFunc(gl.ONE, q.claro ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
      gl.uniform2f(u.R, q.w, q.h);
      gl.uniform2f(u.B, q.mw, q.mh);
      gl.uniform2f(u.F, q.vivas[0], q.vivas[1]);
      gl.uniform1f(u.t, q.t);
      gl.uniform1f(u.e, q.e);
      gl.uniform1f(u.D, q.dpr * q.grao);
      gl.uniform1f(u.vz, q.voz);
      gl.uniform1f(u.claro, q.claro ? 1 : 0);
      gl.uniform1f(u.pu, q.gesto);
      gl.uniform1f(u.op, q.forca);
      gl.uniform1i(u.J, q.viagem);
      gl.uniform1i(u.M, q.repouso);
      gl.uniform1i(u.Q, q.qual);
      gl.uniform3f(u.ink, ...q.cores[0]);
      gl.uniform3f(u.ac, ...q.cores[1]);
      gl.uniform3f(u.ra, ...q.cores[2]);
      /* menos área, menos luz por grão: a mesma quantidade de pontos num desenho pequeno viraria um borrão branco */
      gl.uniform4f(u.L, q.x, q.y, q.escala, (Math.min(1, q.escala / 230) * Math.min(1, graos / q.quantos)) as number);
      gl.uniform3f(u.mao, ...q.mao);
      gl.drawArrays(gl.POINTS, 0, Math.min(graos, q.quantos));
    },
    encerrar() {
      for (const f of feitos.values()) gl.deleteProgram(f.p);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
