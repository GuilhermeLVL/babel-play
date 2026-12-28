/**
 * O MOTOR DE PARTÍCULAS das histórias animadas (openspec `livro-em-historia`): o que o protótipo "Frasy Sinal" validou,
 * só com o que a história usa. Ver LEIA-ME.md. Quem chama é o `palco.ts`; nenhuma tela fala com este arquivo.
 */
import { criarRitmo, nitidezInicial } from './ritmo.js';

/* Motor do Sinal: 65 mil partículas com posição e velocidade na placa de vídeo.
   Cada uma é puxada por uma mola até o alvo e arrastada por um fluido que o ponteiro agita.
   Alvos ordenados por x: toda transição varre da esquerda para a direita, como áudio. */
/* `parado`: um quadro só, sem movimento. `leve` (o Modo desempenho): tudo se mexe, com menos pontos por centímetro, sem o
   fluido do ponteiro e no máximo 60 quadros por segundo. */
export function criarMotor(THREE, cv, Tema, { parado: still = false, leve = false } = {}) {
  const corta = new AbortController();
  /* mexer o ponteiro acorda o palco parado */
  const ouvir = (tipo, f) =>
    window.addEventListener(
      tipo,
      (e) => {
        S.acorda();
        f(e);
      },
      { signal: corta.signal },
    );
  let vivo = true,
    relogio = 0,
    quadro = 0;
  let R;
  try {
    R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: true, powerPreference: 'high-performance' });
    if (!R.capabilities.isWebGL2) throw 0;
  } catch {
    return null;
  }
  const gl = R.getContext(),
    FT = gl.getExtension('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType;
  gl.getExtension('EXT_color_buffer_half_float');
  const phone = innerWidth < 700,
    /* o Modo desempenho (e o aparelho fraco, que entra nele sozinho) desenha perto da metade dos pontos */
    D = phone ? (leve ? 128 : 160) : leve ? 192 : 256,
    N = D * D,
    dpr = nitidezInicial({
      largura: innerWidth,
      altura: innerHeight,
      razao: devicePixelRatio,
      toque: !!window.matchMedia?.('(pointer: coarse)').matches,
      leve,
    });
  R.setPixelRatio(dpr);
  R.setClearColor(0, 0);
  R.autoClear = false;
  const V2 = THREE.Vector2,
    V3 = THREE.Vector3,
    V4 = THREE.Vector4,
    sc = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100),
    g = new THREE.BufferGeometry(),
    rnd = new Float32Array(N * 4),
    ref = new Float32Array(N * 3),
    R0 = Math.random;
  for (let i = 0; i < N; i++) {
    rnd.set([i / N, R0(), R0(), R0()], i * 4);
    ref.set([((i % D) + 0.5) / D, (Math.floor(i / D) + 0.5) / D, 0], i * 3);
  }
  const dt4 = (a) => {
      const t = new THREE.DataTexture(a, D, D, THREE.RGBAFormat, THREE.FloatType);
      t.needsUpdate = true;
      return t;
    },
    tG = dt4(rnd),
    tA = dt4(new Float32Array(N * 4)),
    tB = dt4(new Float32Array(N * 4)),
    tRA = dt4(new Float32Array(N * 4)),
    tRB = dt4(new Float32Array(N * 4)),
    NB = 36,
    tBN = new THREE.DataTexture(new Float32Array(NB * 24 * 4), NB, 24, THREE.RGBAFormat, THREE.FloatType),
    mask0 = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  /* A matéria "Letra": 64 sinais de várias escritas num quadro só (8 × 8). Só o alfa vale; a cor é a da partícula. */
  const letras = () => {
    const c = document.createElement('canvas'),
      x = c.getContext('2d'),
      t = new THREE.CanvasTexture(c);
    c.width = c.height = 512;
    if (!x) return mask0;
    x.font = '700 46px system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#fff';
    [...'aegkmrstABEFGKMRSQWZñçãéøßжяфщюДЖЯאשמבعسموあのめかをふ語字音声文話한글말ΩλπΣ&?@']
      .slice(0, 64)
      .forEach((l, i) => x.fillText(l, (i % 8) * 64 + 32, (i >> 3) * 64 + 34));
    t.flipY = false;
    return t;
  };
  mask0.needsUpdate = true;
  tBN.needsUpdate = true;
  g.setAttribute('position', new THREE.BufferAttribute(ref, 3));
  for (const [n, k] of [
    ['ca', 1],
    ['cb', 1],
    ['na', 3],
    ['nb', 3],
  ]) {
    const b = new THREE.BufferAttribute(new Float32Array(N * k), k);
    b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(n, b);
  }
  const rt = (w, h, t = FT, f = THREE.NearestFilter) =>
    new THREE.WebGLRenderTarget(w, h, {
      type: t,
      format: THREE.RGBAFormat,
      minFilter: f,
      magFilter: f,
      depthBuffer: false,
      stencilBuffer: false,
    });
  let P0 = rt(D, D),
    P1 = rt(D, D),
    W0 = rt(D, D),
    W1 = rt(D, D),
    F0,
    F1,
    Q0,
    Q1,
    DV,
    fw = 1,
    fh = 1;
  /* passos de tela cheia */
  const oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    os = new THREE.Scene(),
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  os.add(quad);
  const mat = (f, u) =>
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'precision highp float;varying vec2 u;\n' + f,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
  const pass = (m, t) => {
    quad.material = m;
    R.setRenderTarget(t);
    R.render(os, oc);
  };
  const C = {
    T: { value: 0 },
    dt: { value: 0.016 },
    K: { value: 1 },
    V: { value: 0.25 },
    ord: { value: 0 },
    jt: { value: 0 },
    spec: { value: new Float32Array(24) },
    au: { value: 0 },
    S: { value: new V2(10, 6) },
    off: { value: new V3() },
    mA: { value: new V4() },
    mB: { value: new V4() },
    voz: { value: 0 },
    hz: { value: new V4() },
    bc: { value: new V4(0, 1, 0, 0) },
    bx: { value: 0 },
    am: { value: new V2(0.3, 1.5) },
    Mr: { value: new THREE.Matrix3() },
    pv: { value: new V3() },
  };
  /* --- fluido --- */
  const px = { value: new V2() },
    hh = { value: 0.1 },
    uF = { value: null },
    uP = { value: null },
    uD = { value: null };
  const mAdv = mat(
    `uniform sampler2D F;uniform vec2 px,S;uniform float dt,h;uniform vec4 m;uniform vec3 mv;
 float c(vec2 p){return (texture2D(F,p+vec2(px.x,0.)).y-texture2D(F,p-vec2(px.x,0.)).y-texture2D(F,p+vec2(0.,px.y)).x+texture2D(F,p-vec2(0.,px.y)).x)/(2.*h);}
 void main(){vec2 v=texture2D(F,u).xy;v=texture2D(F,u-v*dt/S).xy*exp(-dt*1.9);
 float c0=c(u);vec2 e=vec2(abs(c(u+vec2(0.,px.y)))-abs(c(u-vec2(0.,px.y))),-abs(c(u+vec2(px.x,0.)))+abs(c(u-vec2(px.x,0.))));v+=e/(length(e)+1e-3)*c0*h*4.*dt;
 vec2 w=(u-.5)*S,a=m.xy,b=m.zw,ab=b-a;float t=clamp(dot(w-a,ab)/(dot(ab,ab)+1e-5),0.,1.),r=length(w-a-ab*t);v+=mv.xy*exp(-r*r/mv.z);
 vec2 q=smoothstep(vec2(0.),vec2(.03),u)*smoothstep(vec2(0.),vec2(.03),1.-u);gl_FragColor=vec4(clamp(v*q.x*q.y,-26.,26.),0.,1.);}`,
    { F: uF, px, h: hh, S: C.S, dt: C.dt, m: { value: new V4(99, 99, 99, 99) }, mv: { value: new V3(0, 0, 0.1) } },
  );
  const mDiv = mat(
    'uniform sampler2D F;uniform vec2 px;uniform float h;void main(){gl_FragColor=vec4((texture2D(F,u+vec2(px.x,0.)).x-texture2D(F,u-vec2(px.x,0.)).x+texture2D(F,u+vec2(0.,px.y)).y-texture2D(F,u-vec2(0.,px.y)).y)/(2.*h),0.,0.,1.);}',
    { F: uF, px, h: hh },
  );
  const mJac = mat(
    'uniform sampler2D Q,E;uniform vec2 px;uniform float h;void main(){gl_FragColor=vec4((texture2D(Q,u+vec2(px.x,0.)).x+texture2D(Q,u-vec2(px.x,0.)).x+texture2D(Q,u+vec2(0.,px.y)).x+texture2D(Q,u-vec2(0.,px.y)).x-h*h*texture2D(E,u).x)*.25,0.,0.,1.);}',
    { Q: uP, E: uD, px, h: hh },
  );
  const mSub = mat(
    'uniform sampler2D F,Q;uniform vec2 px;uniform float h;void main(){vec2 g=vec2(texture2D(Q,u+vec2(px.x,0.)).x-texture2D(Q,u-vec2(px.x,0.)).x,texture2D(Q,u+vec2(0.,px.y)).x-texture2D(Q,u-vec2(0.,px.y)).x)/(2.*h);gl_FragColor=vec4(texture2D(F,u).xy-g,0.,1.);}',
    { F: uF, Q: uP, px, h: hh },
  );
  /* --- partículas --- */
  const OSSO = `uniform sampler2D RA,RB,BN;uniform vec4 rg;
 vec4 bn(int b,int l){return texelFetch(BN,ivec2(b,l),0);}
 /* cada partícula conhece até 4 articulações, da ponta para a raiz; o peso dobra em vez de quebrar */
 vec3 osso(vec3 p,vec4 r,int l,float zc){float Dz=0.;for(int k=0;k<4;k++){float q=k==0?r.x:k==1?r.y:k==2?r.z:r.w;if(q<1.)break;int b=int(q);float w=fract(q)*1.002;vec4 a=bn(b,l),c=bn(b,l+1),e=bn(b,l+2),f=bn(b,l+3),o=bn(b,l+4),h=bn(b,l+5);
  vec2 z=p.xy;float t=(a.z+c.x*sin(c.y-c.z*w))*w,C=cos(t),N=sin(t);vec2 d=(p.xy-a.xy)*mix(vec2(1.),e.zw,w);if(h.x!=0.){Dz+=d.x*sin(h.x)*w;d.x*=mix(1.,cos(h.x),w);}Dz+=h.z*w;p.xy=a.xy+vec2(C*d.x-N*d.y,N*d.x+C*d.y)+e.xy*w;
  p.xy+=o.xy*w*vec2(sin(c.w+z.x*o.z+z.y*o.w),sin(c.w*1.13+z.x*o.z*1.4+1.3));
  if(f.x>0.){float y=p.y+c.x*0.+f.y,n=floor((y-f.w)/f.x);p.y=y-n*f.x;if(n>.5)p.x+=f.z;}else if(f.x<0.){float x=p.x+f.y;p.x=f.w+mod(x-f.w,-f.x);}
 }
 /* longe ou perto, a cena parada continua igual ao desenho; a profundidade só aparece quando a câmera se mexe */
 p.xy*=1.-p.z*zc;p.z+=Dz;return p;}
`,
    ALVO =
      OSSO +
      `uniform sampler2D A,B,G;uniform float T,K,V,ord,au,jt;uniform float spec[24];uniform vec2 S;uniform vec3 off;uniform vec4 mA,mB,hz,bc;uniform float voz,bx;uniform vec2 am;
 mat2 ro(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
 /* coreografias: 1 respirar 2 girar 3 vórtice 4 batida 5 chuva 6 cardume 7 bandeira 8 esteira */
 vec3 mov(vec3 p,vec4 m,vec4 g){if(m.x<.5)return p;float t=T*m.y,s=m.z;vec3 c=vec3(0.,m.w,0.),q=p-c;
  if(m.x<1.5)q*=1.+s*sin(t);
  else if(m.x<2.5)q.xz=ro(t)*q.xz;
  else if(m.x<3.5)q.xy=ro(t/(length(q.xy)*.9+.35))*q.xy*(1.+s*sin(t*2.+g.y*6.));
  else if(m.x<4.5){float b=fract(t);q*=1.+s*(exp(-b*9.)+.6*exp(-abs(b-.28)*14.));}
  else if(m.x<5.5){float H=S.y*1.15;q.y=H*.5-mod(H*.5-q.y+t*(.6+.8*g.y),H);}
  else if(m.x<6.5)q+=s*vec3(sin(t+q.y*1.3+g.y*.7),cos(t*.8+q.x*1.1+g.z*.5),sin(t*1.1+q.x*.9)*1.4);
  else if(m.x<7.5){q.z+=s*sin(q.x*1.7-t*2.)*.7;q.y+=s*sin(q.x*1.2-t*1.6)*.25;}
  else if(m.x<8.5){float W=S.x*1.25;q.x=mod(q.x+t+W*.5,W)-W*.5;}
  else if(m.x<9.5){float b=sin(t);b=b*b*b;q.x+=s*b*2.4+q.y*s*cos(t)*1.1;}
  else if(m.x<10.5)q.xy*=vec2(1.+s*sin(t),1.-s*1.3*sin(t));
  else if(m.x<11.5){float k=step(.8,g.y),b=fract(t*.35+g.x*7.);q.y-=k*b*b*S.y*.3*s;q.x+=k*b*.04;}
  else if(m.x<12.5)q.xz=ro(s*sin(t))*q.xz;
  else{float b=fract(t);q.xy+=s*exp(-b*7.)*vec2(sin(b*70.),cos(b*53.)*.6);}
  return c+q;}
 float wv(vec3 p){return sin(p.x*1.1+T*1.3+p.z*.72)*.5+sin(p.x*2.7-T*2.1+p.z*1.3)*.32+sin(p.x*5.9+T*3.4-p.z*2.)*.17;}
 float sp(float x){float i=clamp(abs(x)/S.x*2.,0.,.99)*23.;int k=int(i);return mix(spec[k],spec[k+1>23?23:k+1],fract(i));}
 float gate(vec4 g){float d=mix(.46*g.x+.12*g.y,.58*g.y,ord)*(1.-jt);return smoothstep(d,d+mix(.42,1.,jt),K);}
 /* o desenho fala: a parte de baixo abre como boca, o corpo incha com a voz e uma parte das partículas sai em ondas, dos dois lados */
 vec3 fala(vec3 p,vec4 g){if(bc.w<.01||abs(p.x-bx)>bc.y*2.2)return p;vec3 q=p-vec3(bx,bc.x,0.);float r=bc.y,j=smoothstep(-.02,-.3,q.y/r);
  q.y-=j*voz*r*.3*bc.z*bc.w;q*=1.+(voz*.1+.05*voz*sin(q.y*5./r-T*11.))*bc.w;
  if(g.w>.84){float i=floor(g.y*4.),h=i<1.?hz.x:i<2.?hz.y:i<3.?hz.z:hz.w,a=(fract(g.x*37.)-.5)*1.5+(fract(g.y*53.)>.5?3.14159:0.),R=r*(1.2+i*.17+h*.1);q=mix(q,vec3(cos(a)*R,sin(a)*R,0.),bc.w*smoothstep(.08,.35,h));}
  return q+vec3(bx,bc.x,0.);}
 uniform vec4 tv,sa,sc;uniform float clima;
 /* troca de cena: o caminho entre um desenho e outro. 1 mergulho 2 vento 3 queda 4 portal 5 redemoinho 6 poeira */
 vec3 passa(vec3 p,vec4 g,float a){if(tv.x<.5||a<.001)return p;vec2 f=tv.zw,d=p.xy-f;float m=a*tv.y,h=fract(g.w*7.3+g.y*3.1),n=smoothstep(.55,1.,h);
  if(tv.x<1.5){p.xy+=d*m*(.7+1.5*g.y);p.z+=m*(1.6+6.6*n*g.y+2.*g.z);}
  else if(tv.x<2.5){p.x+=m*(1.2+2.6*g.y);p.y+=m*sin(p.x*1.1+g.y*5.)*.7;p.z+=m*(6.4*n*g.z);}
  else if(tv.x<3.5){p.y+=m*(2.+3.*g.y);p.z+=m*(5.5*n*g.z);p.x+=m*(g.w-.5)*.8;}
  else if(tv.x<4.5){p.xy=mix(p.xy,f,min(1.,m*(.6+.4*g.y)));p.z-=m*(3.+4.*g.y);}
  else if(tv.x<5.5){float t=m*(2.2+2.*g.y);p.xy=f+ro(t)*d*(1.-.45*m);p.z+=m*(5.8*n*g.y+sin(t+g.z*6.)*.8);}
  else p+=m*vec3((g.y-.5)*1.4,g.z*.9,3.5*n*g.w);
  return p;}
 /* momento forte: sai de um ponto do desenho e avança para quem assiste. Só uma parte das partículas vai */
 vec3 salta(vec3 p,vec4 g){if(sa.z<.002)return p;vec2 d=p.xy-sa.xy;float L=length(d)+1e-3,h=fract(g.w*7.3+g.y*3.1),q=step(h,sc.x),w=exp(-L*L/(sc.y*sc.y)),E=sa.z;
  if(sa.w<1.5){float k=min(1.,E*w*1.5)*q;p.z=mix(p.z,1.5+6.8*pow(g.y,1.4),k);p.xy+=(d/L*(.3+.9*g.z)+vec2(g.y-.5,fract(g.z*9.7)-.4)*1.3)*E*w*q;}
  else if(sa.w<2.5){float t=E*w*1.5;p.xy=sa.xy+ro(t)*d*(1.-.55*E*w);p.z-=E*w*2.2;}
  else if(sa.w<3.5){float r=exp(-pow((L-sc.z*4.2)/.55,2.));p.z+=E*r*(1.3+4.5*q*g.y);p.xy+=d/L*r*E*.12;}
  else if(sa.w<4.5){p.y-=E*(.1+.16*g.y);p.z-=E*.3;}
  else{float k=min(1.,E*w*1.4)*q;p.y+=E*w*q*(.6+1.8*g.y);p.z=mix(p.z,1.5+6.8*pow(g.z,1.4),k);}
  return p;}
vec3 alvo(vec2 u,vec4 g,out float arc){vec4 a=texture2D(A,u),b=texture2D(B,u);if(rg.x>.5)a.xyz=osso(a.xyz,texture2D(RA,u),12,rg.z);if(rg.y>.5)b.xyz=osso(b.xyz,texture2D(RB,u),18,rg.w);float s=gate(g);arc=sin(s*3.14159);a.y+=wv(a.xyz)*a.w*(am.x+V*am.y)*mix(1.,.25+2.6*sp(a.x),au);b.y+=wv(b.xyz)*b.w*(am.x+V*am.y)*mix(1.,.25+2.6*sp(b.x),au);if(rg.y>.5&&b.w>.5){b.xy+=vec2(sin(T*.31+g.y*40.),cos(T*.23+g.z*40.))*(.2+.35*clima);b.z+=voz*(1.+3.2*clima)*g.y;}return salta(passa(fala(mix(mov(a.xyz,mA,g),mov(b.xyz,mB,g),s),g),g,arc),g)+off;}`;
  const uPos = { value: null },
    uVel = { value: null },
    phys = { k: { value: 38 }, c: { value: 7 }, w: { value: 0.2 }, f: { value: 3 }, up: { value: 0 } },
    rp = { value: new V4(0, 0, 9, 0) },
    hd = { value: new V4(0, 0, 0, 0) },
    imp = { value: new V3() },
    snap = { value: 1 },
    FXU = {
      tv: { value: new V4() },
      sa: { value: new V4(0, 0, 0, 0) },
      sc: { value: new V4(0.3, 2, 0, 0) },
      clima: { value: 0.35 },
    },
    RG = { RA: { value: tRA }, RB: { value: tRB }, BN: { value: tBN }, rg: { value: new V4() } },
    tg = { A: { value: tA }, B: { value: tB }, G: { value: tG } };
  const mVel = mat(
    ALVO +
      `uniform sampler2D X,Y,F;uniform float dt,k,c,w,f,up,snap;uniform vec4 rp,hd;uniform vec3 imp,pv;uniform mat3 Mr;
 vec3 curl(vec3 p){p*=1.25;float t=T*.35;return vec3(cos(p.y*1.7+t)-sin(p.z*1.3-t*1.2)+.5*cos(p.y*4.1-t*2.),cos(p.z*1.5+t*.8)-sin(p.x*1.9+t)+.5*sin(p.x*4.3+t*1.7),cos(p.x*1.6-t)-sin(p.y*1.4+t));}
 void main(){vec4 g=texture2D(G,u);vec3 p=texture2D(X,u).xyz,v=texture2D(Y,u).xyz;float arc;vec3 t=alvo(u,g,arc),d=t-p;
 if(snap>.5||(mB.x>4.5&&mB.x<5.5&&K>.98&&abs(d.y)>S.y*.6)||(mB.x>7.5&&K>.98&&abs(d.x)>S.x*.7)){gl_FragColor=vec4(d/dt,1.);return;}if(dot(v,v)>8000.)v=vec3(0.);vec3 P=Mr*(p-pv)+pv,e=vec3(0.);
 vec3 a=d*k*(.55+.9*g.z);a+=curl(p+g.w*.35)*(w*2.2+arc*(5.+w*9.));a.y+=up*(.5+sin(T*.7+g.w*6.28))*1.4;
 vec2 q=P.xy/S+.5;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){vec2 fl=texture2D(F,q).xy;float m=min(1.,length(fl)*.6);e.xy+=(fl*(.7+.6*g.y)-(Mr*v).xy*m)*f*3.;e.z+=length(fl)*(g.w-.5)*f*1.5;}
 vec2 r=P.xy-rp.xy;float l=length(r)+1e-3,rg=exp(-pow((l-rp.z*7.)/.55,2.))*exp(-rp.z*1.9);e.xy+=r/l*rg*rp.w*(60.+60.*g.y);e.z+=rg*rp.w*70.*(g.w-.3);
 r=P.xy-hd.xy;l=length(r)+.12;float hl=hd.z/(l*l+.35);e.xy+=(-r/l*22.+vec2(-r.y,r.x)/l*26.)*hl*(.5+g.y);a+=e*Mr;
 v+=(imp*(.4+g.y))*Mr;v=(v+a*dt)*exp(-c*dt*(1.-.6*min(1.,hl)));gl_FragColor=vec4(clamp(v,-40.,40.),1.);}`,
    {
      ...tg,
      T: C.T,
      K: C.K,
      V: C.V,
      ord: C.ord,
      jt: C.jt,
      au: C.au,
      spec: C.spec,
      S: C.S,
      off: C.off,
      mA: C.mA,
      mB: C.mB,
      voz: C.voz,
      hz: C.hz,
      bc: C.bc,
      bx: C.bx,
      am: C.am,
      Mr: C.Mr,
      pv: C.pv,
      dt: C.dt,
      X: uPos,
      Y: uVel,
      F: uF,
      ...phys,
      rp,
      hd,
      imp,
      snap,
      ...RG,
      ...FXU,
    },
  );
  const mPos = mat(
    OSSO +
      `uniform sampler2D X,Y,A,B,G;uniform float dt,K,ord,jt;void main(){vec3 p=texture2D(X,u).xyz+texture2D(Y,u).xyz*dt;
 /* o que a articulação andou neste quadro passa direto para a partícula: sem atraso e sem borrão */
 if(rg.x+rg.y>.5){vec4 g=texture2D(G,u);float d=mix(.46*g.x+.12*g.y,.58*g.y,ord)*(1.-jt),s=smoothstep(d,d+mix(.42,1.,jt),K);
  if(rg.x>.5&&s<1.){vec3 a=texture2D(A,u).xyz;vec4 r=texture2D(RA,u);p+=(osso(a,r,0,rg.z)-osso(a,r,12,rg.z))*(1.-s);}
  if(rg.y>.5&&s>0.){vec3 a=texture2D(B,u).xyz;vec4 r=texture2D(RB,u);p+=(osso(a,r,6,rg.w)-osso(a,r,18,rg.w))*s;}}
 gl_FragColor=vec4(p,1.);}`,
    { X: uPos, Y: uVel, dt: C.dt, A: tg.A, B: tg.B, G: tg.G, K: C.K, ord: C.ord, jt: C.jt, ...RG },
  );
  const U = {
    off: C.off,
    ...RG,
    olho: { value: new V3(0, 0, 10) },
    nev: { value: 1 },
    MA: { value: mask0 },
    MB: { value: mask0 },
    qa: { value: new V4() },
    qb: { value: new V4() },
    T: C.T,
    K: C.K,
    ord: C.ord,
    jt: C.jt,
    X: uPos,
    Y: uVel,
    G: tg.G,
    L: { value: letras() },
    px: { value: 1 },
    dim: { value: 1 },
    m: { value: 0 },
    es: { value: 1 },
    gli: { value: 0 },
    tw: { value: 0 },
    luz: { value: 0 },
    ink: { value: new V3(1, 1, 1) },
    own: { value: new V3(1, 0.4, 0.2) },
    cell: { value: 0.05 },
    pv: C.pv,
    cut: { value: new V2(0, 0) },
    solid: { value: 1 },
  };
  const dots = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: U,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader: `
 ${OSSO}uniform sampler2D MA,MB;uniform vec4 qa,qb;uniform vec3 olho,off;uniform float nev;float vis(vec3 p,vec4 r,int l,sampler2D M,vec4 q,float zc){float v=1.;for(int k=0;k<4;k++){float b=k==0?r.x:k==1?r.y:k==2?r.z:r.w;if(b<1.)break;int i=int(b);vec4 a=bn(i,l),f=bn(i,l+3),h=bn(i,l+5);v*=mix(1.,a.w,min(1.,fract(b)*1.6));vec2 c=p.xy/(1.-p.z*zc);if(f.x!=0.){float L=abs(f.x),x=((f.x>0.?c.y:c.x)-f.w)/L;v*=smoothstep(0.,h.y,x)*smoothstep(1.,1.-h.y,x);}if(h.w!=0.){vec2 e=olho.xy+(p.xy-olho.xy)*olho.z/(olho.z-p.z);vec2 m=texture2D(M,e*q.zw+q.xy).rg;v*=h.w>1.5?mix(m.y,1.,smoothstep(.3,1.4,p.z)):1.-m.x*smoothstep(1.6,.5,p.z);}}return v;}
 attribute float ca,cb;attribute vec3 na,nb;uniform vec3 pv;uniform vec2 cut;uniform sampler2D X,Y,G;uniform float T,K,ord,jt,px,m,es,gli,tw,luz,cell;varying float al,hot,ang,st;varying vec2 ch;
 void main(){vec2 u=position.xy;vec4 g=texture2D(G,u);vec3 p=texture2D(X,u).xyz,v=texture2D(Y,u).xyz;float d=mix(.46*g.x+.12*g.y,.58*g.y,ord)*(1.-jt),s=smoothstep(d,d+mix(.42,1.,jt),K),sp=length(v.xy);
 if(gli>0.){float b=floor(p.y*13.),q=floor(T*8.);float n=fract(sin(b*12.9+q*78.2)*43758.5);p.x+=step(.95,n)*(fract(n*91.)-.5)*.5*gli;}
 if(m>1.5&&m<2.5)p.xy=(floor(p.xy/cell)+.5)*cell;
 vec4 mv=modelViewMatrix*vec4(p-pv,1.);gl_Position=projectionMatrix*mv;float z=min(5.,10./max(.3,-mv.z));z=mix(clamp(z*(1.-min(p.z,0.)*.1),.8,1.6),max(.62,z),nev);float b=px*es*z*(.78+.6*g.z);
 al=clamp(1.+p.z*.065*nev,.3,1.)*(.55+.45*g.z);if(tw>0.){al*=.55+.6*sin(T*(1.+g.y*4.)+g.w*40.)*step(.4,g.y);b*=1.+1.7*step(.985,g.w);}
 if(rg.x>.5&&s<1.)al*=mix(vis(p-off,texture2D(RA,u),0,MA,qa,rg.z),1.,s);if(rg.y>.5&&s>0.)al*=mix(1.,vis(p-off,texture2D(RB,u),6,MB,qb,rg.w),s);al*=smoothstep(.7,2.6,-mv.z);ang=atan(v.y,v.x);st=0.;
 /* volume: some o que está atrás, luz de cima à esquerda; no claro, a sombra é que é densa */
 vec3 n=mix(na,nb,s);float nl=min(1.,length(n));if(nl>.05){vec3 w=normalize(normalMatrix*n);float li=max(dot(w,normalize(vec3(-.5,.62,.6))),0.),f=smoothstep(-.05,.2,w.z),q=mix(.36+1.*li*li+.12*li,1.1-.82*li,luz);al=mix(al,f*q+.018,nl*nl);b*=mix(1.,.86+.25*q,nl);}
 if(m<.5){}else if(m<1.5){st=clamp(sp*1.3,1.4,9.);b*=1.5+min(sp*.75,5.);al*=.9;}else if(m<2.5){b=cell*px*z*98.;al=min(1.,al*1.35);}else if(m<3.5){float k=step(g.w,${phone ? '.04' : '.016'});b*=7.*k;al*=k;}else if(m<4.5){float k=step(.84,g.w);b*=mix(1.05,2.1+2.3*g.y*g.y,k);st=k;}else{b*=4.3;al*=.2+luz*.07;}
 ch=floor(vec2(fract(g.w*511.),g.y)*8.);gl_PointSize=b*(1.+luz*.1);hot=clamp(mix(ca,cb,s)+sin(s*3.14159)*.6*(1.-jt)*step(.4,g.y),0.,1.);hot=mix(hot,step(p.x,cut.x),cut.y);}`,
      fragmentShader: `uniform sampler2D L;uniform vec3 ink,own;uniform float dim,m,luz;varying float al,hot,ang,st;varying vec2 ch;
 void main(){vec2 c=gl_PointCoord-.5;float d,a;if(m<.5)a=1.-smoothstep(.28,.5,length(c));else if(m<1.5){c.y=-c.y;c=vec2(c.x*cos(ang)+c.y*sin(ang),-c.x*sin(ang)+c.y*cos(ang));d=length(vec2(c.x,c.y*st));a=1.-smoothstep(.3,.5,d);}
 else if(m<2.5){a=step(max(abs(c.x),abs(c.y)),.44);}else if(m<3.5)a=texture2D(L,(ch+gl_PointCoord)/8.).a;else if(m<4.5){d=length(c);a=st>.5?smoothstep(.5,.44,d)*(smoothstep(.3,.45,d)*.9+.12):1.-smoothstep(.28,.5,d);}else{d=length(c);a=exp(-d*d*13.)-.04;}
 if(a<.01)discard;gl_FragColor=vec4(mix(ink,own,hot),clamp(a*al*(1.+luz*.25),0.,1.)*dim);}`,
    }),
  );
  dots.frustumCulled = false;
  sc.add(dots);

  const S = {
    N,
    phone,
    forca: 1,
    VW: 10,
    VH: 6,
    level: 0.25,
    cam: { y: 0, z: 10, rx: 0, ry: 0, py: 0 },
    giro: { on: false, auto: 0.35, v: 0, vx: 0, lim: 0, rx: 0.12 },
    par: 1,
    A: null,
    B: null,
    tw: null,
    maos: true,
    agita: true,
    zoom: 1,
    fluxo: 1,
    mexeu: 0,
    fundo: 'a,button,input,label,#tudo,footer,[data-painel]',
    acorda() {},
  };
  S.size = () => {
    R.setSize(innerWidth, innerHeight, false);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    S.VH = 2 * Math.tan((17.5 * Math.PI) / 180) * 10;
    S.VW = S.VH * cam.aspect;
    C.S.value.set(S.VW, S.VH);
    U.px.value = R.getPixelRatio() * Math.max(1.35, Math.min(2.1, innerHeight / 520));
    U.cell.value = S.VH / (phone ? 290 : 170);
    const w = cam.aspect > 1 ? 144 : Math.max(48, Math.round(144 * cam.aspect)),
      h = Math.max(48, Math.round(w / cam.aspect));
    if (w != fw || h != fh) {
      [F0, F1, Q0, Q1, DV].forEach((t) => t?.dispose());
      fw = w;
      fh = h;
      const L = THREE.LinearFilter,
        H = THREE.HalfFloatType;
      F0 = rt(w, h, H, L);
      F1 = rt(w, h, H, L);
      Q0 = rt(w, h, H, L);
      Q1 = rt(w, h, H, L);
      DV = rt(w, h, H, L);
      for (const t of [F0, F1, Q0, Q1, DV]) {
        R.setRenderTarget(t);
        R.clear();
      }
      px.value.set(1 / w, 1 / h);
      hh.value = S.VW / w;
    }
  };
  S.size();
  const put = (k, s) => {
    const t = k == 'a' ? tA : tB,
      c = g.attributes['c' + k];
    t.image.data.set(s.p);
    t.needsUpdate = true;
    c.array.set(s.c);
    c.needsUpdate = true;
    const n = g.attributes['n' + k];
    if (s.n) {
      n.array.set(s.n);
      n.needsUpdate = true;
      n.z = 0;
    } else if (!n.z) {
      n.array.fill(0);
      n.needsUpdate = true;
      n.z = 1;
    }
    C[k == 'a' ? 'mA' : 'mB'].value.set(...(s.m || [0, 0, 0, 0]));
    const q = s.rig;
    RG.rg.value[k == 'a' ? 'x' : 'y'] = q ? 1 : 0;
    RG.rg.value[k == 'a' ? 'z' : 'w'] = q ? 1 / q.z0 : 0;
    if (q) {
      const t = k == 'a' ? tRA : tRB;
      t.image.data.set(q.w);
      t.needsUpdate = true;
      U[k == 'a' ? 'MA' : 'MB'].value = q.tex || mask0;
    }
  };
  const ss = (a, b, x) => {
    x = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };
  S.pair = (a, b) => {
    if (S.A !== a) {
      S.A = a;
      put('a', a);
    }
    if (S.B !== b) {
      S.B = b;
      put('b', b);
    }
  };
  S.tela = R.domElement;
  S.go = (st, ms = 1500, cm, ord = 0) => {
    const G3 = !!(st.obj || st.gira);
    cm = { y: 0, z: 10, ...cm };
    if (!G3) {
      S.cam.ry = Math.atan2(Math.sin(S.cam.ry), Math.cos(S.cam.ry));
      cm = { rx: 0, ry: 0, ...cm };
    } else {
      cm.py = st.py || 0;
      if (!S.giro.on) {
        S.giro.v = 0;
        S.cam.rx = S.cam.rx || 0.02;
      }
      S.giro.lim = st.lim || 0;
      S.giro.vai = st.vai || 0;
      S.giro.auto = st.auto ?? 0.35;
      if (st.ry != null && !S.giro.on) {
        cm.ry = st.ry;
      }
    }
    S.giro.on = G3;
    if (S.B === st && !S.tw && C.K.value >= 1) {
      if (cm) S.tw = { t: 0, d: 0.8, c0: { ...S.cam }, c1: cm, cam: 1 };
      return;
    }
    if (!S.B) {
      S.pair(st, st);
      C.K.value = 1;
      snap.value = 3;
      /* a primeira cena não vem de lugar nenhum: a tinta aparece aos poucos, em vez de estalar pronta */
      U.dim.value = 0;
      if (cm) Object.assign(S.cam, cm);
      return;
    }
    C.ord.value = ord;
    S.pair(S.B, st);
    C.K.value = 0;
    S.tw = { t: 0, d: still ? 0.001 : ms / 1000, c0: { ...S.cam }, c1: cm };
  };
  let hzT = 0; /* liga a fala num desenho: centro, altura e quanto a boca abre */
  S.fala = (on, { x = 0, y = 0, r = 1, boca = 1 } = {}) => {
    S.falaOn = on;
    if (on) {
      C.bc.value.x = y;
      C.bc.value.y = r;
      C.bc.value.z = boca;
      C.bx.value = x;
    }
  };
  S.nivel = () => C.voz.value;
  S.salto = (x, y, o = {}) => {
    const q = S.phone ? 0.8 : 1;
    Object.assign((S.sl = { t: 0, d: o.d || 1.5, f: (o.f ?? 1) * q, at: o.at || 0.16 }));
    FXU.sa.value.set(x, y, 0, o.tipo || 1);
    FXU.sc.value.set(o.q ?? 0.3, o.r ?? 1.6, 0, 0);
    if (o.cam) S.chute = o.cam;
  };
  S.passagem = (t, f, x, y) => FXU.tv.value.set(t, f, x, y);
  S.clima = 0.35;
  S.estoura = () => {
    const q = Math.min(1, 0.25 + S.VW / 14);
    S.solto = 1.6;
    rp.value.set((R0() - 0.5) * 3 * q, 1 + (R0() - 0.5) * 2, 0, 3.2 * q);
    S.push((R0() - 0.5) * 6 * q, (2 + R0() * 4) * q, 3 * q);
    setTimeout(() => rp.value.set((R0() - 0.5) * 5 * q, 0.5, 0, 2.4 * q), 160);
  };
  S.troca = (st) => {
    S.B = st;
    put('b', st);
    S.A = null;
    C.K.value = 1;
    S.tw = null;
  };
  S.corte = (x, on) => {
    U.cut.value.x = x;
    S.cutT = on ? 1 : 0;
  };
  S.cutT = 0;
  S.k = () => C.K.value;
  S.scrub = (a, b, k) => {
    S.tw = null;
    C.ord.value = 0;
    S.pair(a, b);
    C.K.value = k;
  };
  const wx = (x) => (x / innerWidth - 0.5) * S.VW,
    wy = (y) => (0.5 - y / innerHeight) * S.VH;
  S.wx = wx;
  S.wy = wy;
  S.pulse = (x, y, f = 1) => rp.value.set(wx(x), wy(y), 0, f);
  S.push = (x, y, z = 0) => {
    imp.value.x += x;
    imp.value.y += y;
    imp.value.z += z;
  };
  S.off = (x, y, z = 0) => C.off.value.set(x, y, z);
  S.audio = (on, sp) => {
    C.au.value = on ? 1 : 0;
    if (sp) C.spec.value.set(sp);
  };
  /* o que o laço reusa a cada quadro, para não deixar lixo para trás */
  const rodada = new THREE.Matrix4(),
    aoContrario = new THREE.Matrix4(),
    tinta = new V3(),
    marca = new V3(),
    cur = [99, 99],
    prev = [99, 99];
  let corTinta = '',
    corMarca = '';
  const cor = (v, c) => {
    const h = Tema.hex(c);
    v.set(h[0], h[1], h[2]);
  };
  let atr = null;
  S.atrai = (x, y, f) => (atr = f ? [x, y, f] : null);
  /* ponteiro: mexer agita, tocar solta uma onda, segurar junta e soltar explode */
  let arr = false,
    pega = null,
    mx = 0.5,
    my = 0.5,
    lx = null,
    ly = 0,
    vx = 0,
    vy = 0,
    press = 0;
  ouvir('pointermove', (e) => {
    mx = e.clientX / innerWidth;
    my = e.clientY / innerHeight;
    cur[0] = wx(e.clientX);
    cur[1] = wy(e.clientY);
    S.mexeu = performance.now();
    if (pega) {
      const dx = (e.clientX - pega[0]) * 0.0085,
        dy = (e.clientY - pega[1]) * 0.006;
      pega = [e.clientX, e.clientY];
      S.cam.ry += dx;
      S.giro.v = dx * 50;
      S.cam.rx = Math.max(-0.8, Math.min(1.1, S.cam.rx + dy));
      S.giro.sol = performance.now();
    }
    if (press && (S.solta1 || e.pointerType != 'mouse') && Math.hypot(e.clientX - lx, e.clientY - ly) > 14) {
      press = 0;
      arr = S.solta1;
    }
  });
  ouvir('pointerleave', () => (cur[0] = cur[1] = 99));
  ouvir('pointerdown', (e) => {
    prev[0] = cur[0] = wx(e.clientX);
    prev[1] = cur[1] = wy(e.clientY);
    if (e.button || e.target.closest?.(S.fundo)) return;
    if (S.solta1) {
      S.solto = 1;
    } else if (S.giro.on) {
      pega = [e.clientX, e.clientY];
      S.giro.v = 0;
      return;
    }
    if (!S.maos && !S.solta1) return;
    press = performance.now();
    lx = e.clientX;
    ly = e.clientY;
  });
  const solta = (e) => {
    if (!press) return;
    if (S.solta1) S.solto = 1;
    const h = Math.min(2.2, (performance.now() - press) / 900);
    press = 0;
    hd.value.z = 0;
    S.pulse(
      e.clientX,
      e.clientY,
      (0.8 + h * 1.3) * (0.15 + 0.85 * S.forca) * (S.solta1 ? Math.min(1, 0.3 + S.VW / 14) : 1),
    );
  };
  ouvir('pointerup', (e) => {
    pega = null;
    arr = false;
    solta(e);
  });
  ouvir('pointercancel', () => {
    press = 0;
    hd.value.z = 0;
  });
  S.dim = (v) => (S.dimT = v);
  S.dimT = 1;
  const lin = (a, b, k) => a + (b - a) * k;
  S.tick = (t, dt) => {
    const E = (k) => (still ? 1 : 1 - Math.exp(-dt * k)),
      th = Tema,
      f = th.fis;
    C.T.value = t;
    C.dt.value = Math.max(0.004, Math.min(0.03, dt));
    {
      const v = S.vozT || 0,
        c = C.voz.value;
      C.voz.value = c + (v - c) * (1 - Math.exp(-dt * (v > c ? 38 : 15)));
      hzT += dt;
      if (hzT > 0.075) {
        hzT = 0;
        const h = C.hz.value;
        h.set(C.voz.value, h.x, h.y, h.z);
      }
      const b = C.bc.value;
      b.w += ((S.falaOn ? 1 : 0) - b.w) * (1 - Math.exp(-dt * 7));
      const cena = S.viva && S.firme && RG.rg.value.y,
        e5 = 1 - Math.exp(-dt * 5);
      C.am.value.x += ((cena ? 0.05 + 0.06 * S.clima : S.viva ? 0.07 : 0.3) - C.am.value.x) * e5;
      C.am.value.y += ((cena ? 0.7 + 1.7 * S.clima : 1.5) - C.am.value.y) * e5;
      C.V.value += S.viva
        ? (C.voz.value - C.V.value) * (1 - Math.exp(-dt * 55))
        : (S.level - C.V.value) * (1 - Math.exp(-dt * 10.5));
    }
    rp.value.z += dt;
    U.dim.value += (S.dimT - U.dim.value) * E(S.dimT < U.dim.value ? 11 : 5);
    if (arr || press) S.solto = 1;
    S.solto = (S.solto || 0) * Math.exp(-dt * 1.15);
    const fm = S.firme && !S.tw && !(S.solto > 0.06),
      so = S.solto || 0,
      fl = fm ? 1 : th.st.flu;
    phys.k.value = lin(phys.k.value, fm ? Math.max(f.k, S.rijo || 64) : f.k / Math.pow(fl, 0.9), E(3));
    phys.c.value = lin(
      phys.c.value,
      fm ? Math.max(f.c, S.rijo ? Math.sqrt(S.rijo) * 1.6 : 14) : f.c / Math.pow(fl, 0.45),
      E(3),
    );
    phys.w.value = lin(
      phys.w.value,
      fm ? f.w * (RG.rg.value.y ? 0.05 + 0.3 * S.clima * (0.4 + C.voz.value) : 0.15) : f.w * fl,
      E(3),
    );
    phys.f.value = lin(phys.f.value, fm ? f.f * 0.12 : f.f * fl, E(3));
    phys.up.value = fm ? 0 : f.u;
    U.gli.value = f.g;
    U.tw.value = f.t;
    {
      /* cena de livro pede traço fino: pixels menores, e as matérias grandes viram ponto */ const rg =
          RG.rg.value.y > 0 || (RG.rg.value.x > 0 && C.K.value < 0.6),
        mt = rg && th.mat != 2 ? 0 : th.mat;
      U.m.value = mt;
      U.cell.value = S.VH / (rg ? (phone ? 300 : 280) : phone ? 290 : 170);
      U.es.value = lin(U.es.value, (rg && th.mat > 2 ? 1 : th.esc) * (mt < 2 ? S.zoom : 1), E(6));
    }
    U.luz.value = lin(U.luz.value, th.claro ? 1 : 0, E(6));
    if (corTinta !== th.c[1]) cor(tinta, (corTinta = th.c[1]));
    if (corMarca !== th.c[2]) cor(marca, (corMarca = th.c[2]));
    const e6 = E(7);
    U.ink.value.lerp(tinta, e6);
    U.own.value.lerp(marca, e6);
    if (S.tw) {
      const w = S.tw;
      w.t += dt;
      const k = Math.min(1, w.t / w.d);
      if (!w.cam) C.K.value = k;
      const e = ss(0, 1, k);
      for (const n in w.c1) S.cam[n] = lin(w.c0[n], w.c1[n], e);
      if (k >= 1) S.tw = null;
    }
    if (S.giro.on) {
      const q = S.giro;
      if (!pega) {
        if (q.vai && Math.abs(S.cam.ry) > q.lim - 0.12) q.auto = -Math.sign(S.cam.ry) * Math.abs(q.auto);
        q.v += (q.auto - q.v) * E(1.3);
        if (!(S.tw && S.tw.c1.ry != null)) S.cam.ry += q.v * dt;
        if (q.lim && Math.abs(S.cam.ry) > q.lim) S.cam.ry += (Math.sign(S.cam.ry) * q.lim - S.cam.ry) * E(5);
        if (performance.now() - (q.sol || 0) > 1800) S.cam.rx += (q.rx - S.cam.rx) * E(1.5);
      }
    }
    U.cut.value.y += (S.cutT - U.cut.value.y) * E(6);
    S.p1 = (S.p1 ?? 1) + (S.par - (S.p1 ?? 1)) * E(5);
    /* personagem em movimento: as partículas andam juntas de uma pose à outra, sem atraso */
    if (S.anda) {
      const a = S.anda;
      if (!a.para || a.t > a.pp * (1 - a.mv)) a.t += dt * 1000;
      while (a.t >= a.pp) {
        a.t -= a.pp;
        a.i = a.j;
        a.j = a.prox(a.j);
      }
      const u = Math.min(1, Math.max(0, (a.t / a.pp - (1 - a.mv)) / a.mv));
      C.jt.value = 1;
      S.scrub(a.E[a.i], a.E[a.j], a.i == a.j ? 1 : u);
      snap.value = 2;
    } else C.jt.value = 0;
    {
      const e = S.sl;
      if (e) {
        e.t += dt;
        const u = e.t / e.d;
        FXU.sa.value.z = u >= 1 ? 0 : e.f * Math.min(1, e.t / e.at) * Math.pow(1 - u, 1.6);
        FXU.sc.value.z = e.t;
        if (u >= 1) S.sl = null;
      }
      FXU.clima.value += ((S.firme ? S.clima : 0.35) - FXU.clima.value) * (1 - Math.exp(-dt * 1.8));
      S.chute = (S.chute || 0) * Math.exp(-dt * 3.2);
    }
    if (so > 0.06 && !S.tw) {
      phys.k.value = lin(26, 8, so);
      phys.c.value = lin(9, 3.4, so);
      phys.f.value = 2.2 + 2.6 * so;
      phys.w.value = 0.12 * so;
    }
    /* articulações: calcula uma vez por quadro e manda agora e antes */
    if (RG.rg.value.x + RG.rg.value.y) {
      const a = S.A?.rig,
        b = S.B?.rig,
        o = tBN.image.data,
        L = NB * 24;
      if (a) a.passo(dt);
      if (b && b !== a) b.passo(dt);
      if (a) {
        o.set(a.o, 0);
        o.set(a.q, L * 2);
        U.qa.value.fromArray(a.mq);
      }
      if (b) {
        o.set(b.o, L);
        o.set(b.q, L * 3);
        U.qb.value.fromArray(b.mq);
      }
      tBN.needsUpdate = true;
    }
    /* fluido */
    if (!still && !leve) {
      const v = mAdv.uniforms;
      if (S.agita && cur[0] < 90 && prev[0] < 90) {
        vx = (cur[0] - prev[0]) / C.dt.value;
        vy = (cur[1] - prev[1]) / C.dt.value;
      } else vx = vy = 0;
      const q = Math.hypot(vx, vy),
        l = q > 24 ? 24 / q : 1;
      v.m.value.set(prev[0], prev[1], cur[0], cur[1]);
      v.mv.value.set(
        vx * l * (arr ? 1.05 : 0.62) * S.forca,
        vy * l * (arr ? 1.05 : 0.62) * S.forca,
        (arr ? 0.13 : 0.09) + Math.min(0.12, q * 0.008),
      );
      prev[0] = cur[0];
      prev[1] = cur[1];
      uF.value = F0.texture;
      pass(mAdv, F1);
      [F0, F1] = [F1, F0];
      uF.value = F0.texture;
      pass(mDiv, DV);
      uD.value = DV.texture;
      for (let j = 0; j < 14; j++) {
        uP.value = Q0.texture;
        pass(mJac, Q1);
        [Q0, Q1] = [Q1, Q0];
      }
      uP.value = Q0.texture;
      uF.value = F0.texture;
      pass(mSub, F1);
      [F0, F1] = [F1, F0];
    }
    S.px = (S.px || 0) + (C.off.value.x - (S.px || 0)) * E(6);
    dots.position.set(S.px, S.cam.py, 0);
    dots.rotation.set(S.cam.rx, S.cam.ry, 0);
    C.pv.value.set(S.px, S.cam.py, 0);
    C.Mr.value.setFromMatrix4(rodada.makeRotationFromEuler(dots.rotation));
    uF.value = F0.texture;
    const h = press ? Math.min(1, (performance.now() - press - 140) / 700) : 0;
    if (h > 0) hd.value.set(cur[0], cur[1], h * S.forca, 0);
    else if (atr) hd.value.set(atr[0], atr[1], lin(hd.value.z, atr[2], E(6.3)), 0);
    else hd.value.z *= Math.exp(-dt * 9);
    if (still) snap.value = 1;
    uPos.value = P0.texture;
    uVel.value = W0.texture;
    pass(mVel, W1);
    [W0, W1] = [W1, W0];
    uVel.value = W0.texture;
    pass(mPos, P1);
    [P0, P1] = [P1, P0];
    uPos.value = P0.texture;
    imp.value.set(0, 0, 0);
    if (snap.value >= 1 && !still) {
      snap.value -= 1;
      if (snap.value < 1) {
        R.setRenderTarget(W0);
        R.clear();
      }
    }
    cam.position.set(
      (S.cam.x || 0) + (mx - 0.5) * 0.5 * S.p1,
      S.cam.y + (0.5 - my) * 0.3 * S.p1,
      S.cam.z - (S.chute || 0) * (1 + 0.35 * Math.sin(t * 31)),
    );
    cam.lookAt(0, S.cam.y * 0.35, 0);
    if (RG.rg.value.x + RG.rg.value.y) {
      dots.updateMatrixWorld();
      /* a névoa (o longe mais claro) troca JUNTO com as partículas: antes o morro de trás escurecia de estalo, com a cena
         velha ainda inteira na tela */
      {
        const nA = S.A?.rig ? S.A.rig.nev : 1,
          nB = S.B?.rig ? S.B.rig.nev : 1;
        U.nev.value += (lin(nA, nB, ss(0.25, 0.9, C.K.value)) - U.nev.value) * E(9);
      }
      U.olho.value
        .copy(cam.position)
        .applyMatrix4(aoContrario.copy(dots.matrixWorld).invert())
        .add(C.pv.value)
        .sub(C.off.value);
    }
    R.setRenderTarget(null);
    R.clear();
    R.render(sc, cam);
  };
  S.proj = (x, y, z) => {
    const v = new V3(x, y - S.cam.py, z).applyEuler(dots.rotation),
      d = v.z;
    v.y += S.cam.py;
    v.project(cam);
    return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight, d];
  };
  S.run = (fn) => {
    /* `t` é o tempo do MUNDO (as ondas de luz e de poeira), não o do relógio: ele desacelera na pausa e retoma dali. */
    let l = 0,
      t = 2;
    const f = (ms) => {
      const dt = still ? 0.016 : Math.min(0.05, Math.max(0.001, ms / 1000 - l));
      l = ms / 1000;
      if (!still) t += dt * S.fluxo;
      try {
        fn?.(t, dt);
      } catch (e) {
        if (!S.erro) {
          S.erro = e;
          console.error(e);
        }
      }
      S.tick(t, dt);
    };
    if (still) {
      const liga = () => (relogio ||= setInterval(() => (S.dorme ? dorme() : f(performance.now())), 120)),
        dorme = () => {
          clearInterval(relogio);
          relogio = 0;
        };
      S.acorda = () => {
        S.dorme = false;
        if (vivo) liga();
      };
      liga();
      return;
    }
    const ritmo = criarRitmo({ q: dpr, minimo: Math.min(dpr, 0.75) });
    let pv = 0,
      pula = false;
    const r = (ms) => {
      quadro = 0;
      if (!vivo || S.dorme) return;
      quadro = requestAnimationFrame(r);
      if (leve && ms - pv < 14) return;
      /* ninguém mexe há um tempo: 30 quadros por segundo bastam, e a bateria agradece */
      const calma = S.calma && ms - pv < 250;
      if (calma && ms - pv < 30) return;
      if (ritmo.meio && (pula = !pula)) return;
      const q = calma ? 0 : ritmo.quadro(ms - pv);
      pv = ms;
      if (q) {
        R.setPixelRatio(q);
        S.size();
      }
      try {
        f(ms);
      } catch (e) {
        if (!S.erro) {
          S.erro = e;
          console.error(e);
        }
      }
    };
    /* dormir é parar de pedir quadros: a última imagem fica na tela e a máquina descansa de verdade */
    S.acorda = () => {
      S.dorme = false;
      if (vivo && !quadro) quadro = requestAnimationFrame(r);
    };
    S.acorda();
  };

  /* ---------- estados: p=[x,y,z,amplitude], c = 0 original a 1 seu ---------- */
  const mk = () => ({ p: new Float32Array(N * 4), c: new Float32Array(N) }),
    set = (s, i, x, y, z, w = 0, c = 0) => {
      s.p[i * 4] = x;
      s.p[i * 4 + 1] = y;
      s.p[i * 4 + 2] = z;
      s.p[i * 4 + 3] = w;
      s.c[i] = c;
    };
  S.mk = mk;
  S.set = set;
  /* desenho a tinta, plano e nítido: serve às cenas e às poses. As partículas são ordenadas por faixa e altura,
    então cada uma acha um lugar vizinho no quadro seguinte e o personagem se mexe em vez de piscar */
  S.tinta = (im, sx, sy, sw, sh, { w = 0.7, h = 0.6, y = 0, prof = 0, pose = 0, larg } = {}) => {
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh);
    const d = x.getImageData(0, 0, sw, sh).data,
      L = [],
      A = [];
    let t = 0,
      ax = sw,
      ay = sh,
      bx = 0,
      by = 0;
    for (let i = 0; i < sw * sh; i++) {
      const a = d[i * 4 + 3];
      if (a < 70) continue;
      const X = i % sw,
        Y = (i / sw) | 0,
        hot = d[i * 4] > 140;
      t += a * (hot ? 1.5 : 1);
      L.push(i);
      A.push(t);
      if (X < ax) ax = X;
      if (X > bx) bx = X;
      if (Y < ay) ay = Y;
      if (Y > by) by = Y;
    }
    if (L.length < 100) return null;
    if (pose) {
      ax = ay = 0;
      bx = larg || sw;
      by = sh;
    }
    const k = Math.min((S.VW * w) / (bx - ax), (S.VH * h) / (by - ay)),
      cx = (ax + bx) / 2,
      cy = (ay + by) / 2,
      M = L.length,
      X = new Float32Array(N),
      Y = new Float32Array(N),
      H = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const v = ((i + R0()) / N) * t;
      let a = 0,
        b = M - 1;
      while (a < b) {
        const m = (a + b) >> 1;
        if (A[m] < v) a = m + 1;
        else b = m;
      }
      const j = L[a];
      X[i] = (j % sw) + R0();
      Y[i] = ((j / sw) | 0) + R0();
      H[i] = d[j * 4] > 140 ? 1 : 0;
    }
    const o = Uint32Array.from({ length: N }, (_, i) => i).sort((a, b) => X[a] - X[b]),
      F = phone ? 40 : 64,
      q = Math.ceil(N / F);
    for (let f = 0; f < F; f++) o.subarray(f * q, Math.min(N, (f + 1) * q)).sort((a, b) => Y[a] - Y[b]);
    const s = mk();
    s.X = new Float32Array(N);
    s.Y = new Float32Array(N);
    s.mp = { k, cx, cy, y, sw, sh, d };
    s.esp = (k * Math.sqrt(M / N) * innerHeight) / S.VH;
    for (let i = 0; i < N; i++) {
      const j = o[i],
        u = (X[j] - cx) * k;
      s.X[i] = X[j];
      s.Y[i] = Y[j];
      const v = (cy - Y[j]) * k;
      set(
        s,
        i,
        u,
        v + y,
        (prof ? ((Y[j] - ay) / (by - ay) - 0.5) * 0.9 + (H[j] ? 0.3 : 0) : 0) + (R0() - 0.5) * 0.05,
        0.035,
        H[j],
      );
    }
    s.obj = 'tinta';
    s.N = N;
    s.py = y;
    s.lim = prof ? 0.1 : 0.16;
    s.auto = 0.05;
    s.vai = 1;
    return s;
  };
  /* a tela fechou: para o laço, solta os ouvintes e devolve a placa de vídeo */
  S.encerra = () => {
    if (!vivo) return;
    vivo = false;
    corta.abort();
    clearInterval(relogio);
    cancelAnimationFrame(quadro);
    [P0, P1, W0, W1, F0, F1, Q0, Q1, DV].forEach((t) => t?.dispose());
    [tG, tA, tB, tRA, tRB, tBN, mask0].forEach((t) => t.dispose());
    g.dispose();
    dots.material.dispose();
    quad.geometry.dispose();
    [mAdv, mDiv, mJac, mSub, mVel, mPos].forEach((m) => m.dispose());
    R.dispose();
    R.forceContextLoss();
  };
  return S;
}
