/** O mínimo de WebGL 2 que o palco em bolinhas usa. */
export interface Fonte {
  atributos: readonly string[];
  v: string;
  f: string;
}
type Valor = number | readonly number[] | Float32Array;
export interface Programa {
  usa(): void;
  /** Só escreve o que a sombra declara; o resto é ignorado, então o mesmo quadro serve para todas. */
  poe(o: Record<string, Valor>): void;
}

export function criarPrograma(gl: WebGL2RenderingContext, { atributos, v, f }: Fonte): Programa {
  const p = gl.createProgram();
  for (const [tipo, fonte] of [
    [gl.VERTEX_SHADER, v],
    [gl.FRAGMENT_SHADER, f],
  ] as const) {
    const s = gl.createShader(tipo);
    if (!s) throw new Error('bolinhas: sem placa de vídeo');
    gl.shaderSource(s, fonte);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
      throw new Error(`bolinhas: ${gl.getShaderInfoLog(s)}`);
    gl.attachShader(p, s);
    gl.deleteShader(s);
  }
  atributos.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
    throw new Error(`bolinhas: ${gl.getProgramInfoLog(p)}`);
  const lugares = new Map<string, [WebGLUniformLocation, number]>();
  const quantos = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < quantos; i++) {
    const u = gl.getActiveUniform(p, i);
    const l = u && gl.getUniformLocation(p, u.name);
    if (u && l) lugares.set(u.name.replace('[0]', ''), [l, u.type]);
  }
  return {
    usa: () => gl.useProgram(p),
    poe(o) {
      for (const nome in o) {
        const u = lugares.get(nome);
        if (!u) continue;
        const [l, tipo] = u;
        const x = o[nome];
        if (typeof x === 'number') {
          if (tipo === gl.SAMPLER_2D) gl.uniform1i(l, x);
          else gl.uniform1f(l, x);
        } else if (tipo === gl.FLOAT_VEC2) gl.uniform2fv(l, x);
        else if (tipo === gl.FLOAT_VEC3) gl.uniform3fv(l, x);
        else if (tipo === gl.FLOAT_VEC4) gl.uniform4fv(l, x);
        else gl.uniform1fv(l, x);
      }
    },
  };
}
