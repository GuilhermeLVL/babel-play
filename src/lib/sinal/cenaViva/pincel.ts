/** Quem põe as bolinhas na tela. O motor junta todas numa lista (7 números cada) e manda pintar de uma vez. */
export const NUMEROS = 6; /* x, y, raio, cor, força, macia */
export const TETO = 22_000;

export interface Pincel {
  medir(w: number, h: number, dpr: number): void;
  /** `cores`: tinta, destaque e a segunda cor, em `#rrggbb`. */
  cores(c: readonly string[]): void;
  pintar(lista: Float32Array, quantas: number): void;
  encerrar(): void;
}
const canais = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);

const VERT = `#version 300 es
in vec3 p; in vec3 q; uniform vec2 tela; uniform float dpr; uniform vec3 cor[3]; out vec3 c; out float a; out float r; out float m;
void main(){gl_Position=vec4(p.x/tela.x*2.-1.,1.-p.y/tela.y*2.,0.,1.);r=p.z*dpr;m=q.z;gl_PointSize=2.*r+2.;c=cor[int(q.x)];a=q.y;}`;
const FRAG = `#version 300 es
precision highp float; in vec3 c; in float a; in float r; in float m; out vec4 o;
void main(){float d=length(gl_PointCoord-.5)*(2.*r+2.);float k=m>.5?pow(max(0.,1.-d/r),2.2):clamp(r+.5-d,0.,1.);o=vec4(c,1.)*a*k;}`;

export function pincelWebGL(cv: HTMLCanvasElement): Pincel | null {
  const g = cv.getContext('webgl2', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
    powerPreference: 'low-power',
  });
  if (!g) return null;
  const prog = g.createProgram();
  for (const [tipo, fonte] of [
    [g.VERTEX_SHADER, VERT],
    [g.FRAGMENT_SHADER, FRAG],
  ] as const) {
    const s = g.createShader(tipo);
    if (!s) return null;
    g.shaderSource(s, fonte);
    g.compileShader(s);
    g.attachShader(prog, s);
  }
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) return null;
  g.useProgram(prog);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, TETO * NUMEROS * 4, g.DYNAMIC_DRAW);
  for (const [i, nome] of ['p', 'q'].entries()) {
    const l = g.getAttribLocation(prog, nome);
    g.enableVertexAttribArray(l);
    g.vertexAttribPointer(l, 3, g.FLOAT, false, NUMEROS * 4, i * 12);
  }
  g.enable(g.BLEND);
  g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  const u = (n: string) => g.getUniformLocation(prog, n);
  const [tela, escala, cor] = [u('tela'), u('dpr'), u('cor')];
  return {
    medir(w, h, dpr) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      g.viewport(0, 0, cv.width, cv.height);
      g.uniform2f(tela, w, h);
      g.uniform1f(escala, dpr);
    },
    cores: (c) => g.uniform3fv(cor, c.flatMap(canais)),
    pintar(lista, quantas) {
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      g.bufferSubData(g.ARRAY_BUFFER, 0, lista, 0, quantas * NUMEROS);
      g.drawArrays(g.POINTS, 0, quantas);
    },
    encerrar: () => g.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}

/** A reserva, e quem faz os cartões da tela Estilo: a mesma lista num canvas comum. */
export function pincel2D(cv: HTMLCanvasElement): Pincel | null {
  const x = cv.getContext('2d');
  if (!x) return null;
  let c: readonly string[] = ['#808080', '#808080', '#808080'];
  let [w, h] = [0, 0];
  return {
    medir(largo, alto, dpr) {
      [w, h] = [largo, alto];
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      x.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0);
    },
    cores: (novas) => void (c = novas),
    pintar(l, n) {
      x.clearRect(0, 0, w, h);
      for (let i = 0; i < n * NUMEROS; i += NUMEROS) {
        const [px, py, r, cor, forca, macia] = [l[i], l[i + 1], l[i + 2], c[l[i + 3]], l[i + 4], l[i + 5]];
        x.globalAlpha = Math.min(1, forca);
        x.fillStyle = cor;
        if (macia) {
          const d = x.createRadialGradient(px, py, 0, px, py, r);
          for (let k = 0; k <= 4; k++)
            d.addColorStop(
              k / 4,
              cor +
                Math.round((1 - k / 4) ** 2.2 * 255)
                  .toString(16)
                  .padStart(2, '0'),
            );
          x.fillStyle = d;
        }
        x.beginPath();
        x.arc(px, py, r, 0, 7);
        x.fill();
      }
    },
    encerrar: () => undefined,
  };
}
