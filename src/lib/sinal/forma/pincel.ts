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
  'mt',
  'Vm',
  'H',
  'aperta',
  'giro',
  'O',
  'V',
  'I',
  'cA',
  'cB',
  'sutil',
  'nasce',
  'saida',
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
  /** O tamanho da forma de onde se sai, em relação ao da chegada: cada uma fica com o seu, e a viagem é um movimento só. */
  saida: number;
  /** O tamanho que manda na luz de cada grão: acompanha a viagem, sem salto. */
  luz: number;
  mw: number;
  mh: number;
  /** O ponteiro: onde está e o quanto está presente, de 0 a 1. */
  mao: Rgb;
  /** A velocidade dele, em telas por segundo, mais ou menos. */
  corre: readonly [number, number];
  /** Por onde ele passou: vinte pontos (x, y, o quanto ainda vale). */
  rastro: Float32Array;
  /** Botão apertado na cena, de 0 a 1, e quanto a pessoa já girou a forma. */
  aperta: number;
  giro: number;
  /** O último toque: onde foi e há quantos segundos (0 = nenhum). */
  toque: Rgb;
  /** O ato em curso: qual, quanto já foi, para que lado e com que força. */
  ato: readonly [number, number, number, number];
  /** Para onde a cena se inclina com o ponteiro, de -1 a 1. */
  inclina: readonly [number, number];
  /** A chegada: 0 = grãos soltos pela tela, 1 = no lugar. */
  nasce: number;
  /** 1 = a cena acompanha um texto: só um detalhe da forma, num oval de beira macia. */
  sutil: number;
  /** O detalhe da forma de onde se sai e o da que chega: centro, aumento e largura do oval (0 = inteira). */
  cortes: readonly [readonly [number, number, number, number], readonly [number, number, number, number]];
  /** Quanto cada grão acende a mais quando o aparelho aguenta menos deles. */
  sobra: number;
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
  /* Sem placa de vídeo o navegador desenha com o processador: cada quadro sai do tempo de ouvir e traduzir. */
  const quem = gl.getExtension('WEBGL_debug_renderer_info');
  const semPlaca = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(
    String(quem ? gl.getParameter(quem.UNMASKED_RENDERER_WEBGL) : ''),
  );
  const sombra = (tipo: number, texto: string) => {
    const s = gl.createShader(tipo) as WebGLShader;
    gl.shaderSource(s, texto);
    gl.compileShader(s);
    return s;
  };
  const doPonto = sombra(gl.FRAGMENT_SHADER, SOMBRA_DO_PONTO);
  const emParalelo = gl.getExtension('KHR_parallel_shader_compile');
  const feitos = new Map<string, { p: WebGLProgram; u: Lugares }>();
  const fazendo = new Map<string, { p: WebGLProgram; v: WebGLShader }>();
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
    semPlaca,
    guardar(qual: 0 | 1, pontos: Float32Array) {
      gl.bindBuffer(gl.ARRAY_BUFFER, nuvens[qual]);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pontos);
    },
    /**
     * Manda preparar o par de formas e diz como está. O programa leva dezenas de milissegundos para ficar pronto: enquanto a placa
     * trabalha (`espera`), a cena de antes segue viva. `falhou` = esta placa não aceitou o programa.
     */
    preparar(de: Parte, para: Parte): 'pronto' | 'espera' | 'falhou' {
      const chave = `${de.chave}>${para.chave}`;
      if (feitos.has(chave)) return 'pronto';
      let f = fazendo.get(chave);
      if (!f) {
        const p = gl.createProgram() as WebGLProgram;
        const v = sombra(gl.VERTEX_SHADER, sombraDoPar(de, para));
        gl.attachShader(p, v);
        gl.attachShader(p, doPonto);
        gl.linkProgram(p);
        f = { p, v };
        fazendo.set(chave, f);
        if (emParalelo) return 'espera';
      }
      if (emParalelo && !gl.getProgramParameter(f.p, emParalelo.COMPLETION_STATUS_KHR) && !gl.isContextLost())
        return 'espera';
      fazendo.delete(chave);
      gl.deleteShader(f.v);
      if (!gl.getProgramParameter(f.p, gl.LINK_STATUS)) {
        gl.deleteProgram(f.p);
        return 'falhou';
      }
      const { p } = f;
      const [velho] = feitos.size >= GUARDADOS ? feitos : [];
      if (velho) {
        gl.deleteProgram(velho[1].p);
        feitos.delete(velho[0]);
      }
      feitos.set(chave, {
        p,
        u: Object.fromEntries(VARIAVEIS.map((n) => [n, gl.getUniformLocation(p, n)])) as Lugares,
      });
      return 'pronto';
    },
    /** Passa a pintar com um par que já está `pronto`. */
    usar(de: Parte, para: Parte): boolean {
      const chave = `${de.chave}>${para.chave}`;
      const f = feitos.get(chave);
      if (!f) return false;
      feitos.delete(chave);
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
      /* com menos grãos, cada um acende e cresce um pouco: a cena muda de textura, não de força */
      const { sobra } = q;
      gl.uniform2f(u.R, q.w, q.h);
      gl.uniform2f(u.B, q.mw, q.mh);
      gl.uniform2f(u.F, q.vivas[0], q.vivas[1]);
      gl.uniform1f(u.t, q.t);
      gl.uniform1f(u.e, q.e);
      gl.uniform1f(u.D, q.dpr * q.grao * sobra ** 0.22);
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
      gl.uniform4f(u.L, q.x, q.y, q.escala, Math.min(1, q.luz / 230) * sobra);
      gl.uniform3f(u.mt, ...q.mao);
      gl.uniform2f(u.Vm, ...q.corre);
      gl.uniform3fv(u.H, q.rastro);
      gl.uniform1f(u.aperta, q.aperta);
      gl.uniform1f(u.giro, q.giro);
      gl.uniform3f(u.O, ...q.toque);
      gl.uniform4f(u.V, ...q.ato);
      gl.uniform2f(u.I, ...q.inclina);
      gl.uniform1f(u.sutil, q.sutil);
      gl.uniform4f(u.cA, ...q.cortes[0]);
      gl.uniform4f(u.cB, ...q.cortes[1]);
      gl.uniform1f(u.nasce, q.nasce);
      gl.uniform1f(u.saida, q.saida);
      gl.drawArrays(gl.POINTS, 0, Math.min(graos, q.quantos));
    },
    encerrar() {
      for (const f of feitos.values()) gl.deleteProgram(f.p);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
