/**
 * A ONDA DO SINAL (openspec `visual-sinal`): fileiras de pontos que ondulam em repouso e se levantam com o som. É o
 * desenho do protótipo "Frasy Sinal" refeito para morar em telas que trabalham: WebGL puro (sem three.js), a conta toda
 * no vertex shader, um desenho por quadro e nenhum dado novo por quadro além de três números.
 *
 * O QUE ELA NUNCA FAZ: rodar escondida (aba em segundo plano ou fora da tela), alocar por quadro, ou segurar a legenda.
 * Em repouso cai para ~20 quadros por segundo; com som, acompanha a tela.
 */
export interface CoresDaOnda {
  traco: readonly [number, number, number];
  destaque: readonly [number, number, number];
}
export interface OpcoesDaOnda {
  cores: () => CoresDaOnda;
  /** O volume do som agora, de 0 a 1. Lido a cada quadro. */
  nivel: () => number;
  /** Menos movimento: um quadro parado, refeito só quando o tamanho ou o tema mudam. */
  parada: boolean;
}
export interface Onda {
  pintar(): void;
  encerrar(): void;
}

const VERTICE = `
attribute vec3 a;
uniform float t, nivel, dpr, razao;
varying float forca, quente;
float onda(float x, float z) {
  return sin(x * 3.1 + t * .9 + z * 2.3) * .5 + sin(x * 7.3 - t * 1.5 + z * 4.1) * .28 + sin(x * 15.7 + t * 2.3 - z * 6.) * .14;
}
void main() {
  float x = a.x * 2. - 1., z = a.y;
  float meio = exp(-x * x * 2.6);
  float voz = nivel * (.3 + 1.1 * meio) * (.5 + .5 * sin(x * 19. - t * 8. + z * 7.));
  float y = onda(x * razao * .3, z * 1.5) * (.34 + .16 * nivel) * (1. - z * .35) + voz * .8 * (1. - z * .55);
  gl_Position = vec4(x * (1.14 - z * .1), y - .42 + z * .74, 0., 1.);
  gl_PointSize = dpr * (1. + 1.2 * a.z) * (1.3 - z * .6) * (1. + nivel * .45);
  forca = (1. - z * .74) * (.45 + .55 * a.z) * (1. - smoothstep(.84, 1., abs(x)));
  quente = step(.955 - nivel * .4 * meio, fract(a.z * 7.13 + a.y * 3.7));
}`;
const PONTO = `
precision mediump float;
uniform vec3 traco, destaque;
varying float forca, quente;
void main() {
  float d = length(gl_PointCoord - .5);
  float cor = 1. - smoothstep(.3, .5, d);
  if (cor < .02) discard;
  gl_FragColor = vec4(mix(traco, destaque, quente) * cor * forca, cor * forca);
}`;

const FILEIRAS = 34;
const QUADRO_EM_REPOUSO = 50;

/** `null` quando o aparelho não tem WebGL (a tela fica como era, sem onda). */
export function criarOnda(canvas: HTMLCanvasElement, o: OpcoesDaOnda): Onda | null {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const parte = (tipo: number, fonte: string) => {
    const s = gl.createShader(tipo);
    if (!s) return null;
    gl.shaderSource(s, fonte);
    gl.compileShader(s);
    return s;
  };
  const programa = gl.createProgram();
  const v = parte(gl.VERTEX_SHADER, VERTICE);
  const p = parte(gl.FRAGMENT_SHADER, PONTO);
  if (!programa || !v || !p) return null;
  gl.attachShader(programa, v);
  gl.attachShader(programa, p);
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) return null;
  gl.useProgram(programa);
  const u = (nome: string) => gl.getUniformLocation(programa, nome);
  const [uT, uNivel, uDpr, uRazao, uTraco, uDestaque] = ['t', 'nivel', 'dpr', 'razao', 'traco', 'destaque'].map(u);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const pontos = gl.createBuffer();
  let quantos = 0;
  let largura = 0;
  let altura = 0;
  const medir = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height || (r.width === largura && r.height === altura)) return;
    largura = r.width;
    altura = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(largura * dpr);
    canvas.height = Math.round(altura * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const colunas = Math.max(90, Math.min(340, Math.round(largura / 4.2)));
    quantos = colunas * FILEIRAS;
    const a = new Float32Array(quantos * 3);
    for (let i = 0, k = 0; i < colunas; i++)
      for (let j = 0; j < FILEIRAS; j++) {
        a[k++] = (i + (j % 2) * 0.5) / colunas;
        a[k++] = j / (FILEIRAS - 1);
        a[k++] = Math.random();
      }
    gl.bindBuffer(gl.ARRAY_BUFFER, pontos);
    gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
    const lugar = gl.getAttribLocation(programa, 'a');
    gl.enableVertexAttribArray(lugar);
    gl.vertexAttribPointer(lugar, 3, gl.FLOAT, false, 0, 0);
    gl.uniform1f(uDpr, dpr);
    gl.uniform1f(uRazao, largura / altura);
  };
  const pintar = () => {
    const c = o.cores();
    gl.uniform3f(uTraco, ...c.traco);
    gl.uniform3f(uDestaque, ...c.destaque);
    if (o.parada) desenhar(1.4, 0);
  };
  const desenhar = (t: number, nivel: number) => {
    if (!quantos) return;
    gl.uniform1f(uT, t);
    gl.uniform1f(uNivel, nivel);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, quantos);
  };

  let vivo = true;
  let visivel = true;
  let quadro = 0;
  let ultimo = 0;
  let nivel = 0;
  const laco = (ms: number) => {
    quadro = 0;
    if (!vivo || !visivel || document.hidden || o.parada) return;
    const alvo = Math.min(1, Math.max(0, o.nivel()));
    const dt = ms - ultimo;
    if (alvo > 0.02 || nivel > 0.02 || dt >= QUADRO_EM_REPOUSO) {
      /* Sobe rápido com a voz e desce devagar: é o que faz parecer respiração, e não tremor. */
      nivel += (alvo - nivel) * (1 - Math.exp(-Math.min(dt, 100) / (alvo > nivel ? 45 : 190)));
      ultimo = ms;
      desenhar(ms / 1000, nivel);
    }
    quadro = requestAnimationFrame(laco);
  };
  const acordar = () => {
    if (vivo && !quadro && visivel && !document.hidden && !o.parada) quadro = requestAnimationFrame(laco);
  };
  const tamanho = new ResizeObserver(() => {
    medir();
    if (o.parada) desenhar(1.4, 0);
  });
  const naTela = new IntersectionObserver(([e]) => {
    visivel = e.isIntersecting;
    acordar();
  });
  const corta = new AbortController();
  document.addEventListener('visibilitychange', acordar, { signal: corta.signal });
  /* A placa de vídeo foi tomada (outro app, economia de energia): a onda some e a tela continua. */
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      vivo = false;
      canvas.hidden = true;
    },
    { signal: corta.signal },
  );
  medir();
  pintar();
  tamanho.observe(canvas);
  naTela.observe(canvas);
  acordar();

  return {
    pintar,
    encerrar() {
      vivo = false;
      cancelAnimationFrame(quadro);
      tamanho.disconnect();
      naTela.disconnect();
      corta.abort();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
