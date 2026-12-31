/**
 * O MOTOR DO SINAL: milhares de pontos com posição, velocidade e cor na placa de vídeo, cada um levado de uma forma à outra.
 *
 * Nasceu do motor das histórias (`src/lib/historia/motor/motor.js`) e se separou dele porque as duas coisas pedem o contrário: a
 * história precisa de ossos, boca e saltos; o app precisa de uma troca de forma muito bem feita, que possa ser interrompida, e
 * de quase nenhum custo parado. Aqui cada quadro são DOIS desenhos (a conta e os pontos), sem nada criado na memória.
 *
 * A folha de batidas da troca, com os números, está em `contas.ts`. Quem chama é `palcoDoApp.ts`, com as formas de `formas.js`.
 */
import { criarRitmo, nitidezInicial } from '../../historia/motor/ritmo.js';
import {
  alturaDaVoz,
  aproxima,
  BATIDAS as M,
  correrAVoz,
  envelope,
  FAIXAS,
  naOrdem,
  ordemDosPontos,
  PAUSA_S,
  vagar,
} from './contas';

/** O maior passo de tempo: a aba voltou depois de um minuto, e a cena continua de onde estava em vez de dar um salto. */
const PASSO_MAX_S = 0.05;
/** Até quando um toque conta como a origem da troca que vem depois dele. */
const GESTO_VALE_MS = 900;
/** O alcance da onda de partida que nasce do dedo, em unidades do palco. */
const ALCANCE_DO_GESTO = 5;
/** O fôlego da forma parada: quanto ela cresce e de quanto em quanto tempo (os dois variam de um ciclo para o outro). */
const FOLEGO = 0.006;
const FOLEGO_S = 3.8;
/** A mão: a que velocidade ela afasta de vez, em quanto tempo pega e em quanto tempo larga (s). */
const MAO_CHEIA = 7;
const MAO_PEGA_S = 0.06;
const MAO_LARGA_S = 0.42;
/** O rastro da mão a segue com este atraso: é o que dá massa ao gesto. */
const MAO_RASTRO_S = 0.11;
/** Em aparelho fraco, depois de baixar a resolução, desenha esta parte dos pontos (cada um um pouco maior). */
const POUCOS = 0.6; /* os três quintos que são desenhados primeiro */
/** Texto constante no shader: número sempre com ponto. */
const n = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

export function criarMotorDoSinal(THREE, cv, Tema, { parado: still = false, leve = false } = {}) {
  const corta = new AbortController();
  const ouvir = (alvo, tipo, f) => alvo.addEventListener(tipo, f, { signal: corta.signal, passive: true });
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
    R0 = Math.random;

  /* ---------- memória da placa ---------- */
  const lista = (q = 4) => new Float32Array(N * q),
    textura = (a) => {
      const t = new THREE.DataTexture(a, D, D, THREE.RGBAFormat, THREE.FloatType);
      t.needsUpdate = true;
      return t;
    },
    alvoDaPlaca = () =>
      new THREE.WebGLRenderTarget(D, D, {
        count: 3,
        type: FT,
        format: THREE.RGBAFormat,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
        stencilBuffer: false,
      });
  /* o acaso de cada ponto: y = a vez dele, z = a massa, w = o que sobrar */
  const acaso = lista();
  for (let i = 0; i < N; i++) {
    acaso[i * 4] = i / N;
    for (let j = 1; j < 4; j++) acaso[i * 4 + j] = R0();
  }
  const tG = textura(acaso);
  /** De onde e para onde: x, y, z e quanto o ponto ondula. `tCor`: a normal e a cor (0 tinta, 1 destaque) do destino. */
  let tDe = textura(lista()),
    tPara = textura(lista());
  const tCor = textura(lista());
  /** O estado: posição, velocidade e pele (normal e cor de agora). `partida`: a foto tirada quando a troca começou. */
  let E0 = alvoDaPlaca(),
    E1 = alvoDaPlaca();
  const partida = alvoDaPlaca();

  /* A matéria "Letra": 64 sinais de várias escritas num quadro só (8 × 8). Só o alfa vale; a cor é a da partícula. */
  const letras = () => {
    const c = document.createElement('canvas'),
      x = c.getContext('2d'),
      t = new THREE.CanvasTexture(c);
    c.width = c.height = 512;
    if (!x) return t;
    x.font = '700 46px system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#fff';
    [...'aegkmrstABEFGKMRSQWZñçãéøßжяфщюДЖЯאשमبعسموあのめかをふ語字音声文話한글말ΩλπΣ&?@']
      .slice(0, 64)
      .forEach((l, i) => x.fillText(l, (i % 8) * 64 + 32, (i >> 3) * 64 + 34));
    t.flipY = false;
    return t;
  };

  /* ---------- o que os shaders leem ---------- */
  const U = {
    A: { value: tDe },
    B: { value: tPara },
    NB: { value: tCor },
    G: { value: tG },
    X: { value: null },
    Y: { value: null },
    C: { value: null },
    O: { value: partida.textures[0] },
    Ov: { value: partida.textures[1] },
    Q: { value: partida.textures[2] },
    T: { value: 0 },
    dt: { value: 0.016 },
    S: { value: new V2(10, 6) },
    /* a viagem: há quanto tempo começou, se ainda dura, se pegou uma outra no meio */
    rel: { value: 0 },
    voo: { value: 0 },
    inter: { value: 0 },
    /* as duas formas são da mesma família: o que já era destaque continua aceso */
    mesma: { value: 0 },
    /* o jeito da viagem (a ordem de `OPCOES_DO_JEITO.transformacao`), quanto ela dura, e o centro e a meia medida das duas formas */
    modo: { value: 0 },
    dura: { value: 1 },
    lado: { value: 1 },
    fA: { value: new V4(0, 0, 1, 1) },
    fB: { value: new V4(0, 0, 1, 1) },
    salta: { value: 1 },
    offA: { value: new V3() },
    offB: { value: new V3() },
    arrasto: { value: new V3() },
    mA: { value: new V4() },
    mB: { value: new V4() },
    /* centro das duas formas, e o fôlego: [quanto, fase] */
    cA: { value: new V2() },
    cB: { value: new V2() },
    fol: { value: new V2() },
    /* a onda e a voz */
    V: { value: 0.25 },
    au: { value: 0 },
    am: { value: new V2(0.3, 1.5) },
    spec: { value: new Float32Array(FAIXAS) },
    /* a mola em repouso e em viagem: rapidez ao quadrado e amortecimento */
    k: { value: 38 },
    z: { value: 0.7 },
    w: { value: 0.2 },
    up: { value: 0 },
    /* a mão, o rastro dela e a força; o toque que se espalha; o dedo que segura */
    mao: { value: new V4(99, 99, 99, 99) },
    vento: { value: new V3() },
    anel: { value: new V4(0, 0, 9, 0) },
    junta: { value: new V3() },
    imp: { value: new V3() },
    pv: { value: new V3() },
    Mr: { value: new THREE.Matrix3() },
  };
  /* só da foto da partida */
  const P = {
    D: { value: new V2(1, M.LEQUE) },
    gesto: { value: new V3() },
    meio: { value: new V4(0, 0, 1, 1) },
  };

  const CABECA = `
 uniform sampler2D A,B,NB,G,X,Y,C,O,Ov,Q;uniform float T,dt,rel,voo,inter,mesma,modo,dura,lado,salta,V,au,k,z,w,up;uniform vec2 S,am,cA,cB,fol;
 uniform vec3 offA,offB,arrasto,vento,junta,imp,pv;uniform vec4 mA,mB,mao,anel,fA,fB;uniform float spec[${FAIXAS}];uniform mat3 Mr;
 mat2 ro(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
 /* coreografias da tela Estilo: 1 respirar 2 girar 3 vórtice 4 batida 5 chuva 6 cardume 7 bandeira 8 esteira 9 a 13 */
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
  else if(m.x<11.5){float l=step(.8,g.y),b=fract(t*.35+g.x*7.);q.y-=l*b*b*S.y*.3*s;q.x+=l*b*.04;}
  else if(m.x<12.5)q.xz=ro(s*sin(t))*q.xz;
  else{float b=fract(t);q.xy+=s*exp(-b*7.)*vec2(sin(b*70.),cos(b*53.)*.6);}
  return c+q;}
 float wv(vec3 p){return sin(p.x*1.1+T*1.3+p.z*.72)*.5+sin(p.x*2.7-T*2.1+p.z*1.3)*.32+sin(p.x*5.9+T*3.4-p.z*2.)*.17;}
 float sp(float x){float i=clamp(abs(x)/S.x*2.,0.,.99)*${n(FAIXAS - 1)};int j=int(i);return mix(spec[j],spec[min(j+1,${FAIXAS - 1})],fract(i));}
 vec3 curl(vec3 p){p*=1.25;float t=T*.35;return vec3(cos(p.y*1.7+t)-sin(p.z*1.3-t*1.2)+.5*cos(p.y*4.1-t*2.),cos(p.z*1.5+t*.8)-sin(p.x*1.9+t)+.5*sin(p.x*4.3+t*1.7),cos(p.x*1.6-t)-sin(p.y*1.4+t));}
 /* a forma viva: ondula com o som, faz a coreografia dela e respira (o alto um pouco depois do baixo) */
 vec3 vivo(vec4 a,vec4 m,vec4 g,vec2 c){a.y+=wv(a.xyz)*a.w*(am.x+V*am.y)*mix(1.,.25+2.6*sp(a.x),au);vec3 q=mov(a.xyz,m,g),e=vec3(c,0.);return e+(q-e)*(1.+fol.x*sin(fol.y-(q.y-c.y)*.55));}
`;
  const passo = (corpo, u) =>
    new THREE.ShaderMaterial({
      glslVersion: '300 es',
      uniforms: u,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `layout(location=0) out vec4 s0;layout(location=1) out vec4 s1;layout(location=2) out vec4 s2;\n${CABECA}${corpo}`,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });

  /* A FOTO DA PARTIDA, uma vez por troca: onde cada ponto está, com que embalo, quando sai e quanto dura a viagem dele. */
  const mPartida = passo(
    `uniform vec2 D;uniform vec3 gesto;uniform vec4 meio;
 void main(){ivec2 i=ivec2(gl_FragCoord.xy);vec4 g=texelFetch(G,i,0);vec3 p=texelFetch(X,i,0).xyz,o=inter>.5?p:texelFetch(A,i,0).xyz+offA;
  float longe=smoothstep(${n(M.PERTO)},${n(M.LONGE)},length(texelFetch(B,i,0).xyz+offB-o)),
   borda=1.-min(1.,length((o.xy-meio.xy)/meio.zw)),dedo=min(1.,length(o.xy-gesto.xy)/${n(ALCANCE_DO_GESTO)}),
   ordem=${n(M.ONDA)}*mix(borda,dedo,gesto.z)+${n(+(1 - M.ONDA).toFixed(3))}*g.y,
   /* quem vai virar destaque viaja no tempo inteiro: chega depois da tinta */
   lento=mix(.86+.08*g.z,1.,texelFetch(NB,i,0).w);
  s0=vec4(p,1.);s1=vec4(texelFetch(Y,i,0).xyz,0.);
  s2=vec4(D.x*D.y*ordem*mix(.3,1.,longe),D.x*(1.-D.y)*lento*mix(.6,1.,longe),0.,1.);}`,
    { ...U, ...P },
  );

  /* A CONTA DE CADA QUADRO */
  const mConta = passo(
    `float caminho(float u){float x=clamp((u-${n(M.SAI)})/${n(+(1 - M.SAI).toFixed(4))},0.,1.);return 1.-pow(1.-pow(x,${n(M.ARRANCA)}),${n(M.FREIA)});}
 float recuo(float u){float s=sin(3.14159*min(1.,u/${n(M.RECUO_ATE)}));return s*s;}
 float ez(float x){x=clamp(x,0.,1.);return x<.5?4.*x*x*x:1.-pow(2.-2.*x,3.)/2.;}
 /* OS OUTROS JEITOS DE VIAJAR: onde o ponto está com a fração G da viagem feita. q: quanto ele já é da forma nova; luz: o
    destaque de passagem. Todos chegam em t com G=1. Só g.y, g.z e g.w são sorte: g.x é a vez do ponto, da esquerda para a direita. */
 vec3 jeito(vec3 o,vec3 t,vec4 g,float G,out float q,out float luz){
  vec2 a=o.xy-fA.xy,b=t.xy-fB.xy;float R=clamp(max(fA.w,fB.w),.8,1.9),m;luz=0.;vec3 p;
  /* redemoinho: gira uma volta para dentro e abre na forma nova */
  if(modo<1.5){q=ez(G*1.25-min(1.2,length(a)/(fA.z+fA.w))*.2);m=sin(q*3.14159);
   vec2 r=ro(-q*6.28318)*(mix(a,b,q)*(1.-.62*m*(.6+.4*g.y)));
   p=vec3(mix(fA.xy,fB.xy,q)+r+(g.yz-.5)*m*.24*R,mix(o.z,t.z,q)+m*(g.w-.5)*.9);}
  /* desmorona: cai como areia, junta no chão e sobe montando a próxima */
  else if(modo<2.5){float chao=max(-S.y*.47,min(fA.y-fA.w,fB.y-fB.w)-.04*R);
   vec3 F=vec3(o.x*1.05-fA.x*.05+(g.y-.5)*.5*R,chao+g.z*g.z*.26*R,o.z+(g.w-.5)*.5);
   if(G<.4){float k=max(0.,G/.4*1.35-(a.y/fA.w*.5+.5)*.25-g.y*.12),c=min(1.,k);p=vec3(mix(o.x,F.x,c),max(F.y,o.y-(o.y-chao+.4*R)*1.25*k*k),mix(o.z,F.z,c));q=0.;}
   else{q=ez((G-.4)/.6*1.3-clamp(b.y/fB.w*.5+.5,0.,1.)*.3);p=mix(F,t,q);p.x+=sin(q*3.14159)*(g.y-.5)*.4*R;}}
  /* varredura: uma linha de cor passa de um lado ao outro e troca o desenho */
  else if(modo<3.5){float x0=min(fA.x-fA.z,fB.x-fB.z)-.5,x1=max(fA.x+fA.z,fB.x+fB.z)+.5,h=(x1-x0)*.5,c=(x0+x1)*.5,l=h*.3,f=mix(-h,h*1.08+l,G);
   q=ez((f-lado*(o.x-c))/l);m=sin(q*3.14159);p=mix(o,t,q);p.y+=m*(g.y-.5)*.9*R;p.x+=lado*m*.14;p.z+=m*(g.w-.3)*.5;luz=m;}
  /* explosão: espalha de uma vez e volta devagar */
  else if(modo<4.5){float k=1.-pow(1.-clamp(G/.3,0.,1.),4.);q=ez((G-.3)/.7*1.15-g.y*.15);
   vec2 d=normalize(a/R+(g.yz-.5)*.9+1e-4)*(.3+g.w*.75)*R*.86;
   p=mix(vec3(fA.xy+a*(1.-.15*k)+d*k,o.z+k*(g.z-.4)*1.6),t,q);}
  /* onda de som: a forma se deita numa onda, e a onda se levanta na próxima */
  else{float W=clamp(max(fA.z,fB.z)*1.2,1.6,S.x*.46),x=g.x*2.-1.,u=ez(G*2.3-min(1.,abs(a.x)/W)*.25),v=ez((G-.52)*2.35-min(1.,abs(b.x)/W)*.12);
   vec2 c=mix(fA.xy,fB.xy,ez(G));
   vec3 M=vec3(c.x+x*W,c.y+(sin(x*9.+T*7.)*.6+sin(x*17.-T*5.)*.4)*.42*R*exp(-x*x*1.6)+(g.y-.5)*.07*R,(g.w-.5)*.5);
   p=mix(mix(o,M,u),t,v);q=v;luz=u*(1.-v)*step(.72,g.z);}
  return p;}
 void main(){ivec2 i=ivec2(gl_FragCoord.xy);vec4 g=texelFetch(G,i,0),nb=texelFetch(NB,i,0),pele=texelFetch(C,i,0);
  vec3 p=texelFetch(X,i,0).xyz+arrasto,v=texelFetch(Y,i,0).xyz,t=vivo(texelFetch(B,i,0),mB,g,cB)+offB;
  /* a mola de cada um: a massa vem do acaso dele */
  float a=z*sqrt(k),o2=max(k*(.55+.9*g.z),a*a+.01),pronta=1.,acesa=1.,luz=0.;
  if(voo>.5){vec4 q=texelFetch(Q,i,0);float u=clamp((rel-q.x)/q.y,0.,1.);vec3 o;
   /* pega no meio de outra troca: segue no embalo em que ia (com a dianteira que a mola já levava, senão ela freava de golpe),
      perde força e daí vira para a forma nova */
   if(inter>.5)o=texelFetch(O,i,0).xyz+texelFetch(Ov,i,0).xyz*(2.*a/o2+${n(M.EMBALO_S)}*(1.-exp(-rel/${n(M.EMBALO_S)})));
   else o=vivo(texelFetch(A,i,0),mA,g,cA)+offA;
   if(modo>.5){float e;t=jeito(o,t,g,clamp(rel/dura,0.,1.),e,luz);pronta=smoothstep(.55,1.,e);acesa=step(.8,e);}
   else{vec3 d=t-o;float L=length(d)+1e-4,longe=smoothstep(${n(M.PERTO)},${n(M.LONGE)},L),e=caminho(u),bojo=sin(3.14159*e)*longe,l=min(L,${n(M.ARCO_MAX)});
   vec3 r=mix(o,t,e);
   t=r-d/L*recuo(u)*min(${n(M.RECUO)}*L,${n(M.RECUO_MAX)})*(1.-inter);
   t+=(vec3(-d.y,d.x,0.)/L*${n(M.ARCO)}*(.75+.5*g.y)+vec3(0.,0.,${n(M.PROFUNDO)}*(g.z-.35))+curl(r*.8+g.w*.2)*${n(M.REDEMOINHO)})*l*bojo;
   pronta=smoothstep(.55,1.,u);acesa=max(max(step(1.,u),1.-smoothstep(.1,.6,L)),mesma*step(.5,pele.w));}}
  /* a vida da forma parada: um passeio miúdo, sempre em curva */
  if(w>.05)t+=curl(t+g.w*.35)*(w-.05)*.075;if(up>0.)t.y+=up*(.5+sin(T*.7+g.w*6.28))*.035;
  /* a mão e o toque empurram na TELA; daí volta para o espaço da forma, que pode estar girada */
  vec3 W=Mr*(t-pv)+pv,f=vec3(0.);
  if(vento.z>.002){vec2 ab=mao.xy-mao.zw,c=W.xy-mao.zw-ab*clamp(dot(W.xy-mao.zw,ab)/(dot(ab,ab)+1e-5),0.,1.);float r=length(c)+1e-4,q=exp(-r*r/${phone ? '.14' : '.2'})*vento.z*(.55+.9*g.y);
   f.xy+=(c/r*.27*min(1.,r*7.)+vento.xy*.16)*q;f.z+=q*.35*(g.w-.3);}
  if(anel.w>.002&&anel.z<2.2){vec2 c=W.xy-anel.xy;float r=length(c)+1e-4,h=(r-5.4*anel.z*(1.-.12*anel.z))/.5,q=exp(-h*h)*cos(h*1.7)*exp(-anel.z*1.35)*anel.w;f.xy+=c/r*q*.24*(.7+.6*g.y);f.z+=q*.3*(g.w-.2);}
  if(junta.z>.002){vec2 c=junta.xy-W.xy;float q=junta.z*exp(-dot(c,c)/2.2)*(.35+.5*g.y);f.xy+=c*q+vec2(-c.y,c.x)*q*.6;}
  t+=f*Mr;
  vec3 d=p-t;
  /* corte seco: a primeira aparição, e a chuva e a esteira, que saem por um lado e entram pelo outro */
  if(salta>.5||(voo<.5&&((mB.x>4.5&&mB.x<5.5&&abs(d.y)>S.y*.6)||(mB.x>7.5&&mB.x<8.5&&abs(d.x)>S.x*.7)))){s0=vec4(t,1.);s1=vec4(0.);s2=salta>.5?nb:pele;return;}
  /* mola exata, com a massa de cada um: igual em 30, 60 ou 120 quadros por segundo */
  v+=(imp*(.4+g.y))*Mr;
  float q=sqrt(o2-a*a),x=exp(-a*dt),c=cos(q*dt),s=sin(q*dt)/q;
  s0=vec4(t+x*(d*(c+a*s)+v*s),1.);
  s1=vec4(clamp(x*(v*(c-a*s)-d*o2*s),-40.,40.),0.);
  /* a pele: a sombra vira a da forma nova na chegada; o destaque apaga na saída e acende por último */
  float cor=max(nb.w*acesa,luz);s2=vec4(mix(pele.xyz,nb.xyz,(1.-exp(-dt*11.))*pronta),mix(pele.w,cor,1.-exp(-dt*(cor>pele.w?7.5:10.))));}`,
    U,
  );
  const tela = new THREE.Scene(),
    camTela = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mConta);
  quad.frustumCulled = false;
  tela.add(quad);
  const passar = (m, alvo) => {
    quad.material = m;
    R.setRenderTarget(alvo);
    R.render(tela, camTela);
  };

  /* ---------- os pontos na tela ---------- */
  /* a ordem de DESENHO: primeiro três de cada cinco pontos, depois os outros dois. Os três quintos sozinhos já são a forma inteira,
     só que mais rala, e quem é desenhado em seguida continua perto na tela (sorteada, a ordem custava um terço a mais da placa) */
  const geo = new THREE.BufferGeometry(),
    onde = lista(3);
  {
    let q = 0;
    for (const vez of [0, 1])
      for (let i = 0; i < N; i++) {
        if ((i % 5) % 2 !== vez) continue;
        onde[q++] = i % D;
        onde[q++] = (i / D) | 0;
        onde[q++] = 0;
      }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(onde, 3));
  const cena = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100),
    F = {
      X: U.X,
      Y: U.Y,
      C: U.C,
      G: U.G,
      T: U.T,
      pv: U.pv,
      L: { value: letras() },
      px: { value: 1 },
      dim: { value: 0 },
      m: { value: 0 },
      es: { value: 1 },
      fino: { value: 1 },
      ralo: { value: 0 },
      luz: { value: 0 },
      ink: { value: new V3(1, 1, 1) },
      own: { value: new V3(1, 0.4, 0.2) },
      cell: { value: 0.05 },
    };
  const pontos = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      uniforms: F,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader: `uniform vec3 pv;uniform sampler2D X,Y,C,G;uniform float T,px,m,es,luz,cell,fino,ralo;varying float al,hot,ang,st;varying vec2 ch;
 mat2 ro(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
 void main(){ivec2 u=ivec2(position.xy);vec4 g=texelFetch(G,u,0),pele=texelFetch(C,u,0);vec3 p=texelFetch(X,u,0).xyz;
 if(m>1.5&&m<2.5)p.xy=(floor(p.xy/cell)+.5)*cell;
 /* o tique de cada grão: a bolha boia, a folha balança, o risco falha, a hachura treme como traço à mão, a listra ondula */
 else if(m>3.5&&m<4.5){p.y+=sin(T*.9+g.w*300.)*.02;p.x+=sin(T*1.4+g.y*30.)*.014;}
 else if(m>5.5&&m<6.5)p.x+=sin(T*1.1+p.y*3.)*.02;
 else if(m>7.5&&m<8.5){float b=floor(p.y*13.),q=floor(T*7.);float n=fract(sin(b*12.9+q*78.2)*43758.5);p.x+=step(.82,fract(T*.19))*step(.94,n)*(fract(n*91.)-.5)*.3;}
 else if(m>8.5&&m<9.5){float q=floor(T*6.);p.xy+=(vec2(fract(sin(q+g.y*91.)*43.),fract(sin(q*1.7+g.w*77.)*71.))-.5)*.022;}
 else if(m>9.5&&m<10.5)p.x+=sin(p.y*7.+T*2.2)*.035*(.6+.4*sin(T*.6));
 /* os dos temas em bolinhas. cai: 0 a 1 na queda de quem se solta da forma (migalha, floco, areia); some: o quanto ele ainda aparece */
 float cai=0.,some=1.;
 if(m>10.5){
  if(m<11.5){float q=floor(T*4.);p.xy+=(vec2(fract(sin(q+g.y*91.)*43.),fract(sin(q*1.7+g.w*77.)*71.))-.5)*.016;}
  else if(m<12.5){if(g.y>.95){cai=fract(T*.22+g.z*9.);p.y-=cai*.6;p.x+=sin(cai*6.+g.z*9.)*.04;some=1.-cai;}}
  else if(m<13.5){p.x+=sin(T*.8+g.y*30.)*.03;if(g.y>.95){cai=fract(T*.12+g.z*7.);p.y+=.4-cai*1.1;p.x+=sin(cai*9.+g.z*20.)*.12;some=sin(cai*3.14159);}}
  else if(m<14.5){float r=pow(.5+.5*sin(T*.9-p.y*1.4),3.);if(g.y>.9){cai=fract(T*.4+g.z*5.);p.x+=cai*.9*(.25+r);p.y+=sin(cai*3.1)*.09*g.z;some=1.-cai;}}
  else if(m<15.5)p.xy=ro(sin(T*1.1+length(p.xy-pv.xy)*3.)*.012)*(p.xy-pv.xy)+pv.xy;
  else if(m<16.5)p.xy+=vec2(sin(T*.7+g.y*50.),cos(T*.6+g.z*50.))*.02;
  else if(m<17.5)p.y+=sin(T*1.1+g.y*20.)*.014;
  else{float q=floor(T*11.);p.y+=step(.93,fract(sin(q*7.7)*437.))*.05;p.x+=(fract(sin(q*3.1)*91.)-.5)*.01;some=.78+.22*fract(sin(q*1.3)*57.);}}
 vec4 mv=modelViewMatrix*vec4(p-pv,1.);gl_Position=projectionMatrix*mv;float z=max(.62,min(5.,10./max(.3,-mv.z))),b=px*es*z*(.78+.6*g.z);
 al=clamp(1.+p.z*.065,.3,1.)*(.55+.45*g.z);if(m>6.5&&m<7.5){al*=.55+.6*sin(T*(1.+g.y*4.)+g.w*40.)*step(.4,g.y);}
 al*=smoothstep(.7,2.6,-mv.z);ang=0.;st=0.;
 /* volume: some o que está atrás, luz de cima à esquerda; no claro, a sombra é que é densa */
 float nl=min(1.,length(pele.xyz));if(nl>.05){vec3 w=normalize(normalMatrix*pele.xyz);float li=max(dot(w,normalize(vec3(-.5,.62,.6))),0.),f=smoothstep(-.05,.2,w.z),q=mix(.36+1.*li*li+.12*li,1.1-.82*li,luz);al=mix(al,f*q+.018,nl*nl);b*=mix(1.,.86+.25*q,nl);}
 if(m<.5){}else if(m<1.5){vec2 v=texelFetch(Y,u,0).xy;float sp=length(v);ang=atan(v.y,v.x);st=clamp(sp*1.3,1.4,9.);b*=1.5+min(sp*.75,5.);al*=.9;}else if(m<2.5){b=cell*px*z*98.;al=min(1.,al*1.35)*mix(1.,step(.86,g.w),ralo);}else if(m<3.5){float k=step(g.w,${phone ? '.04' : '.016'});b*=7.*k;al*=k;}else if(m<4.5){float k=step(.93,g.w);b*=mix(.9,(4.2+5.*g.y*g.y)*fino,k);al*=mix(1.5-fino,1.2,k);st=k;}else if(m<5.5){b*=4.3;al*=.2+luz*.07;}
 /* os grãos com desenho: uns poucos grandes, que se leem, sobre um fundo fino que segura a forma */
 else if(m<10.5){float k=step(m<6.5?.95:m<7.5?.955:m<8.5?.86:m<9.5?.82:.84,g.w);st=k;ang=0.;
  if(m<6.5){b*=mix(.9,(5.4+4.2*g.y)*fino,k);ang=g.x*628.+sin(T*1.2+g.y*9.+p.x*2.)*.9;}
  else if(m<7.5)b*=mix(.85,(4.6+6.*g.y*g.y)*fino,k);
  else if(m<8.5)b*=mix(.9,(3.6+2.*g.y)*fino,k);
  else b*=mix(.9,(3.8+1.8*g.y)*fino,k);
  al*=mix(m<7.5?1.42-fino:.62,1.35,k);}
 ch=floor(vec2(fract(g.w*511.),g.y)*8.);
 if(m>10.5){float k=max(step(m<11.5?.85:m<12.5?.88:m<13.5?.945:m<14.5?.7:m<15.5?.85:m<16.5?.93:m<17.5?.92:.9,g.w),step(.0001,cai));st=k;
  float t=m<11.5?4.6+3.*g.y:m<12.5?3.4+2.4*g.z:m<13.5?6.+5.*g.z:m<14.5?1.5+g.z:m<15.5?4.4+2.*g.y:m<16.5?6.+6.*g.y*g.y:m<17.5?5.4+4.*g.y:4.4+2.*g.y;
  b*=mix(m<14.5&&m>13.5?.78:.9,t*fino,k);
  if(m<11.5)ang=(g.y-.5)*.9+.5;else if(m<12.5)ang=g.z*50.;else if(m<13.5)ang=T*(g.y-.5)*1.4+g.z*6.;else if(m<15.5&&m>14.5)ang=-atan(p.y-pv.y,p.x-pv.x)+1.5708;
  else if(m<17.5&&m>16.5){ang=g.y*6.28+T*.25*(g.z-.5);ch.x=cos(T*(.6+g.y)+g.z*30.);}
  al*=mix(m<14.5&&m>13.5?.9:.62,m<16.5&&m>15.5?1.5*pow(.5+.5*sin(T*(.9+g.y*1.5)+g.z*60.),2.):1.35,k)*some;}gl_PointSize=b*(1.+luz*.1);hot=clamp(pele.w,0.,1.);}`,
      fragmentShader: `uniform sampler2D L;uniform vec3 ink,own;uniform float dim,m,luz;varying float al,hot,ang,st;varying vec2 ch;
 void main(){vec2 c=gl_PointCoord-.5;float d,a;if(m<.5)a=1.-smoothstep(.28,.5,length(c));else if(m<1.5){c.y=-c.y;c=vec2(c.x*cos(ang)+c.y*sin(ang),-c.x*sin(ang)+c.y*cos(ang));d=length(vec2(c.x,c.y*st));a=1.-smoothstep(.3,.5,d);}
 else if(m<2.5){a=step(max(abs(c.x),abs(c.y)),.44);}else if(m<3.5)a=texture2D(L,(ch+gl_PointCoord)/8.).a;else if(m<4.5){d=length(c);a=st>.5?smoothstep(.5,.44,d)*(smoothstep(.3,.45,d)*.9+.12):1.-smoothstep(.28,.5,d);}else if(m<5.5){d=length(c);a=exp(-d*d*13.)-.04;}
 else if(st<.5)a=1.-smoothstep(.28,.5,length(c));
 else{c*=2.;d=length(c);
  if(m<6.5){c=vec2(c.x*cos(ang)-c.y*sin(ang),c.x*sin(ang)+c.y*cos(ang));a=smoothstep(0.,.14,.46*(1.-c.x*c.x)-abs(c.y));}
  else if(m<7.5)a=smoothstep(.66,.5,sqrt(abs(c.x))+sqrt(abs(c.y))-.42);
  else if(m<8.5)a=smoothstep(.26,.12,abs(c.x))*smoothstep(1.,.8,abs(c.y));
  else if(m<9.5)a=smoothstep(.24,.1,abs(c.x+c.y)*.707)*smoothstep(1.,.85,d);
  else if(m<10.5)a=smoothstep(.26,.12,abs(c.y))*smoothstep(1.,.85,abs(c.x));
  else if(m<11.5||m>12.5&&m<13.5||m>14.5&&m<15.5||m>16.5&&m<17.5){vec2 e=vec2(c.x*cos(ang)-c.y*sin(ang),c.x*sin(ang)+c.y*cos(ang));
   if(m<11.5)a=smoothstep(.02,.12,mix(.5,.05,(e.x+1.)*.5)-abs(e.y))*step(abs(e.x),.92);
   else if(m<13.5)a=max(smoothstep(.32,.16,d),pow(abs(cos(atan(e.y,e.x)*3.)),14.)*smoothstep(1.,.88,d));
   else if(m<15.5)a=smoothstep(.22,.1,abs(e.y+e.x*e.x*.16))*smoothstep(1.,.86,abs(e.x));
   else a=smoothstep(-.6,-.5,e.y)*smoothstep(.97,.87,e.y+abs(e.x)/max(.16,abs(ch.x))*1.75)*(ch.x>0.?1.:.5);}
  else if(m<12.5)a=step(d,.95)*step(.3,fract(sin(dot(floor((c+ang)*3.2),vec2(12.99,78.2)))*43758.));
  else if(m<14.5)a=smoothstep(1.,.75,d);
  else if(m<16.5)a=smoothstep(.34,.16,d)+.4*pow(max(0.,1.-d),1.6);
  else{vec2 e=abs(c);a=step(e.x,.92)*step(e.y,.7)*(1.-.62*step(e.x,.5)*step(e.y,.32));}}
 if(a<.01)discard;gl_FragColor=vec4(mix(ink,own,hot),clamp(a*al*(1.+luz*.25),0.,1.)*dim);}`,
    }),
  );
  pontos.frustumCulled = false;
  cena.add(pontos);
  /** A parte dos pontos que está sendo desenhada (1 = todos). */
  let parte = 1;

  const S = {
    N,
    phone,
    /** A força do ponteiro (1 = afasta uns 30 px). */
    forca: 1,
    VW: 10,
    VH: 6,
    /** O volume da onda sem som nenhum. */
    level: 0.25,
    giro: { rx: 0.02 },
    par: 1,
    /** `firme`: forma para ler, com mola mais dura. `viva`: a onda acompanha a voz. */
    firme: false,
    viva: false,
    /** O tamanho dos grãos com desenho (folha, estrela, bolha): menor sobre letra, que precisa ser lida. */
    fino: 1,
    vozT: 0,
    agita: true,
    maos: true,
    calma: false,
    /** Ninguém mexe há muito tempo: a cena vai parando, sem tranco, e o palco dorme. */
    repousa: false,
    fundo: 'a,button,input,label',
    B: null,
  };
  S.size = () => {
    R.setSize(innerWidth, innerHeight, false);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    S.VH = 2 * Math.tan((17.5 * Math.PI) / 180) * 10;
    S.VW = S.VH * cam.aspect;
    U.S.value.set(S.VW, S.VH);
    F.px.value = R.getPixelRatio() * Math.max(1.35, Math.min(2.1, innerHeight / 520));
    F.cell.value = S.VH / (phone ? 290 : 170);
  };
  S.size();

  /* ---------- a forma ---------- */
  /** Põe a forma na ordem canônica (uma vez só) e mede o meio e o tamanho dela. */
  const casar = (st) => {
    if (!st.casada) {
      /* da mesma família da que está na tela, cada ponto fica no papel que já tinha */
      const o = st.familia && S.B?.familia === st.familia ? S.B.casada : ordemDosPontos(st.p, 4);
      st.p = naOrdem(st.p, o, 4);
      st.c = naOrdem(st.c, o, 1);
      if (st.n) st.n = naOrdem(st.n, o, 3);
      st.casada = o;
    }
    if (!st.meio) {
      let x = 0,
        y = 0,
        q = 0;
      const J = 16;
      for (let i = 0; i < N; i += J) {
        x += st.p[i * 4];
        y += st.p[i * 4 + 1];
        q++;
      }
      x /= q;
      y /= q;
      let a = 0,
        b = 0;
      for (let i = 0; i < N; i += J) {
        a += Math.abs(st.p[i * 4] - x);
        b += Math.abs(st.p[i * 4 + 1] - y);
      }
      /* a média do desvio vezes dois e pouco é perto da ponta; o que passa da tela não conta como borda */
      st.meio = [x, y, Math.max(0.3, Math.min(S.VW * 0.5, (a / q) * 2.1)), Math.max(0.3, (b / q) * 2.1)];
    }
    return st;
  };
  const por = (st) => {
    casar(st);
    S.B = st;
    tPara.image.data.set(st.p);
    tPara.needsUpdate = true;
    const o = tCor.image.data;
    for (let i = 0, a = 0, b = 0; i < N; i++, a += 4, b += 3) {
      if (st.n) {
        o[a] = st.n[b];
        o[a + 1] = st.n[b + 1];
        o[a + 2] = st.n[b + 2];
      } else o[a] = o[a + 1] = o[a + 2] = 0;
      o[a + 3] = st.c[i];
    }
    tCor.needsUpdate = true;
    const m = st.m;
    if (m) U.mB.value.set(m[0], m[1] ?? 0, m[2] ?? 0, m[3] ?? 0);
    else U.mB.value.set(0, 0, 0, 0);
    U.cB.value.set(st.meio[0], st.meio[1]);
  };

  /* ---------- a câmera, que também tem massa ---------- */
  const eixo = (v) => ({ v, d: 0, para: v }),
    camera = { rx: eixo(0), ry: eixo(0), py: eixo(0) };
  /** Leva o eixo ao destino sem passar dele, a partir da velocidade em que está. */
  const levar = (e, w, dt) => {
    const x = e.v - e.para,
      q = Math.exp(-w * dt),
      j = e.d + w * x;
    e.v = e.para + (x + j * dt) * q;
    e.d = (e.d - w * j * dt) * q;
  };
  const giro = { on: false, auto: 0.35, v: 0, lim: 0, vai: 0, espera: 0, sol: 0 };
  let pega = null;

  /** Quanto falta da viagem (s) e o quanto ela dura inteira. */
  let fimDoVoo = 0,
    prontaEm = 0;
  const gesto = { x: 0, y: 0, em: -1e9 };
  const simular = (dt) => {
    U.dt.value = dt;
    U.X.value = E0.textures[0];
    U.Y.value = E0.textures[1];
    U.C.value = E0.textures[2];
    passar(mConta, E1);
    const q = E0;
    E0 = E1;
    E1 = q;
    U.X.value = E0.textures[0];
    U.Y.value = E0.textures[1];
    U.C.value = E0.textures[2];
    U.arrasto.value.set(0, 0, 0);
    U.imp.value.set(0, 0, 0);
  };
  const olhar = (st, rx = 0) => {
    const g3 = !!(st.obj || st.gira);
    if (Math.abs(camera.ry.v) > Math.PI) camera.ry.v = Math.atan2(Math.sin(camera.ry.v), Math.cos(camera.ry.v));
    camera.ry.para = 0;
    camera.rx.para = g3 ? rx : 0;
    if (g3) camera.py.para = st.py || 0;
    giro.on = g3;
    giro.lim = st.lim || 0;
    giro.vai = st.vai || 0;
    giro.auto = st.auto ?? 0.35;
    giro.v = camera.ry.d;
  };
  /** Leva os pontos à forma `st` em `ms`. `o.off`: o lugar dela na tela. `o.de`: de onde nascem, na primeira vez. `o.modo`: o jeito. */
  S.go = (st, ms = 1500, o = {}) => {
    const off = o.off || [U.offB.value.x, U.offB.value.y];
    olhar(st, o.rx);
    if (still) return trocarParado(st, off);
    if (!S.B) {
      /* a primeira aparição: os pontos já estão na linha do silêncio, e a forma sai dela */
      por(o.de || st);
      U.offB.value.set(off[0], off[1], 0);
      for (const e of Object.values(camera)) e.v = e.para;
      S.px = off[0];
      U.voo.value = 0;
      U.salta.value = 1;
      simular(0.016);
      U.salta.value = 0;
      if (!o.de) return;
    } else if (S.B === st && !U.voo.value && off[0] === U.offB.value.x && off[1] === U.offB.value.y) return;
    /* No meio de outra troca vale onde cada ponto ESTÁ; com a forma pronta, ela continua viva até a vez de cada um sair. */
    const noMeio = !!U.voo.value && U.rel.value < fimDoVoo * 0.92;
    const deOnde = S.B.meio;
    U.mesma.value = st.familia && st.familia === S.B.familia ? 1 : 0;
    const t = tDe;
    tDe = tPara;
    tPara = t;
    U.A.value = tDe;
    U.B.value = tPara;
    U.offA.value.copy(U.offB.value);
    U.mA.value.copy(U.mB.value);
    U.cA.value.copy(U.cB.value);
    P.meio.value.set(deOnde[0] + U.offA.value.x, deOnde[1] + U.offA.value.y, deOnde[2], deOnde[3]);
    por(st);
    U.offB.value.set(off[0], off[1], 0);
    U.inter.value = noMeio ? 1 : 0;
    U.rel.value = 0;
    U.voo.value = 1;
    fimDoVoo = Math.max(0.2, ms / 1000 - M.FOLGA_DA_MOLA_S);
    /* interrompida no meio, ou entre duas formas da mesma família, a viagem é a de sempre: direta */
    U.modo.value = noMeio || U.mesma.value ? 0 : o.modo || 0;
    U.dura.value = fimDoVoo;
    U.lado.value = document.documentElement.dir === 'rtl' ? -1 : 1;
    U.fA.value.copy(P.meio.value);
    U.fB.value.set(st.meio[0] + off[0], st.meio[1] + off[1], st.meio[2], st.meio[3]);
    /* interrompida, ninguém espera na fila: a pessoa já mudou de ideia */
    P.D.value.set(fimDoVoo, noMeio ? M.LEQUE * 0.45 : M.LEQUE);
    P.gesto.value.set(gesto.x, gesto.y, performance.now() - gesto.em < GESTO_VALE_MS ? 1 : 0);
    prontaEm = fimDoVoo + M.FOLGA_DA_MOLA_S + PAUSA_S;
    passar(mPartida, partida);
  };
  /** A mesma forma com outros números (a pessoa arrasta uma barra): cada ponto segue o seu, sem viagem. */
  S.troca = (st) => {
    por(st);
    U.voo.value = 0;
    if (still) U.salta.value = 1;
  };
  /* Sem movimento, a troca é de opacidade: apaga, muda e acende (o navegador faz, sem quadro nosso). É `animate`, e não uma
     transição: com menos movimento o CSS do app zera a duração de toda transição, e isto virava um corte. */
  let trocaParada = 0;
  const TROCA_PARADA_MS = 150;
  const trocarParado = (st, off) => {
    const primeira = !S.B;
    clearTimeout(trocaParada);
    const muda = () => {
      por(st);
      U.offB.value.set(off[0], off[1], 0);
      for (const e of Object.values(camera)) e.v = e.para;
      S.px = off[0];
      S.dorme = false;
      S.tick(0.016);
    };
    if (primeira || !cv.animate) return muda();
    const some = { duration: TROCA_PARADA_MS, easing: 'ease', fill: 'forwards' };
    cv.animate({ opacity: 0 }, some);
    trocaParada = window.setTimeout(() => {
      muda();
      cv.animate({ opacity: [0, 1] }, some);
    }, TROCA_PARADA_MS);
  };

  /* ---------- a mão ---------- */
  const wx = (x) => (x / innerWidth - 0.5) * S.VW,
    wy = (y) => (0.5 - y / innerHeight) * S.VH;
  S.wx = wx;
  S.wy = wy;
  let mx = 0.5,
    my = 0.5,
    maoX = 99,
    maoY = 99,
    tem = false,
    antesX = 99,
    antesY = 99,
    ventoX = 0,
    ventoY = 0,
    press = 0,
    pressX = 0,
    pressY = 0,
    andou = 0;
  const sumiu = () => (tem = false);
  ouvir(window, 'pointermove', (e) => {
    mx = e.clientX / innerWidth;
    my = e.clientY / innerHeight;
    maoX = wx(e.clientX);
    maoY = wy(e.clientY);
    if (!tem) {
      /* entrou agora: o rastro começa onde ela está, em vez de atravessar a tela atrás dela */
      antesX = maoX;
      antesY = maoY;
      U.mao.value.set(maoX, maoY, maoX, maoY);
      tem = true;
    }
    if (pega) {
      const dx = (e.clientX - pega[0]) * 0.0085,
        dy = (e.clientY - pega[1]) * 0.006;
      andou += Math.abs(e.clientX - pega[0]) + Math.abs(e.clientY - pega[1]);
      pega[0] = e.clientX;
      pega[1] = e.clientY;
      camera.ry.v += dx;
      giro.v = dx * 50;
      camera.rx.v = Math.max(-0.8, Math.min(1.1, camera.rx.v + dy));
      camera.rx.d = 0;
      giro.sol = performance.now();
    }
    if (press && e.pointerType != 'mouse' && Math.hypot(e.clientX - pressX, e.clientY - pressY) > 14) press = 0;
  });
  ouvir(document.documentElement, 'pointerleave', sumiu);
  ouvir(window, 'blur', sumiu);
  ouvir(window, 'pointerdown', (e) => {
    gesto.x = wx(e.clientX);
    gesto.y = wy(e.clientY);
    gesto.em = performance.now();
    if (e.button || e.target.closest?.(S.fundo)) return;
    pressX = e.clientX;
    pressY = e.clientY;
    andou = 0;
    if (giro.on) {
      pega = [e.clientX, e.clientY];
      giro.v = 0;
    } else if (S.maos) press = performance.now();
  });
  ouvir(window, 'pointerup', (e) => {
    /* tocar sem arrastar solta uma onda que se espalha; segurar antes de soltar a deixa maior */
    if (press || (pega && andou < 8))
      S.pulse(e.clientX, e.clientY, 0.75 + (press ? Math.min(2, (performance.now() - press) / 900) : 0));
    pega = null;
    press = 0;
    if (e.pointerType != 'mouse') tem = false;
  });
  ouvir(window, 'pointercancel', () => {
    press = 0;
    pega = null;
    tem = false;
  });
  S.pulse = (x, y, f = 1) => still || U.anel.value.set(wx(x), wy(y), 0, f);
  S.push = (x, y, z = 0) => {
    U.imp.value.x += x;
    U.imp.value.y += y;
    U.imp.value.z += z;
  };
  /** A página rolou: a forma anda COM ela (o que falta, um oitavo, a mola busca: dá peso sem descolar do texto). */
  S.off = (x, y) => {
    const b = U.offB.value,
      dx = x - b.x,
      dy = y - b.y;
    if (!dx && !dy) return;
    b.set(x, y, 0);
    for (const v of [U.offA.value, U.fA.value, U.fB.value]) {
      v.x += dx;
      v.y += dy;
    }
    U.arrasto.value.x += dx * 0.875;
    U.arrasto.value.y += dy * 0.875;
  };
  S.audio = (on) => (S.ouve = on);
  S.dim = (v) => (S.dimT = v);
  S.dimT = 1;

  /* ---------- um quadro ---------- */
  const correndo = new Float32Array(FAIXAS),
    rot = new THREE.Matrix4(),
    tintaAlvo = new V3(),
    corAlvo = new V3();
  let cores = '',
    T = 0,
    voz = 0,
    folego = 0,
    fase = 0,
    ritmoDaVida = 1,
    olhoX = 0,
    olhoY = 0,
    paralaxe = 1,
    acordado = 0;
  S.px = 0;
  S.tick = (dt) => {
    /* o tempo da cena é nosso: para e volta devagar, e não dá salto quando a aba volta */
    ritmoDaVida = still ? 1 : aproxima(ritmoDaVida, S.repousa ? 0 : 1, S.repousa ? 0.7 : 0.25, dt);
    acordado += dt;
    T += dt * ritmoDaVida;
    U.T.value = still ? 2 : T;
    const chega = (de, para, tau) => (still ? para : aproxima(de, para, tau, dt)),
      f = Tema.fis,
      flu = Tema.st.flu,
      emVoo = !!U.voo.value;
    if (emVoo) {
      U.rel.value += dt;
      /* a cor ainda está acendendo depois da chegada; a viagem só acaba com ela */
      if (U.rel.value > prontaEm) U.voo.value = 0;
    }

    /* a voz: envelope, a corrida do meio para as pontas e o passeio da onda sem som */
    voz = envelope(voz, S.vozT || 0, dt);
    correrAVoz(correndo, U.spec.value, voz, T, dt);
    U.au.value = chega(U.au.value, S.ouve ? 1 : 0, 0.18);
    const am = U.am.value;
    am.x = chega(am.x, S.viva ? 0.07 : 0.3, 0.3);
    U.V.value = chega(
      U.V.value,
      S.viva ? alturaDaVoz(voz) : S.level * (1 + 0.3 * vagar(T * 0.8, 1)),
      S.viva ? 0.03 : 0.3,
    );

    /* o fôlego: cada um com o seu tamanho e o seu tempo */
    fase = (fase + ((dt * ritmoDaVida * 6.2832) / FOLEGO_S) * (1 + 0.16 * vagar(T * 0.5, 3))) % 6.2832;
    const respira = S.firme && S.agita && !still && !(emVoo && U.rel.value < prontaEm - PAUSA_S);
    folego = chega(folego, respira ? FOLEGO * (S.B?.obj ? 1 : 0.45) : 0, 0.5);
    U.fol.value.set(folego * (1 + 0.35 * vagar(T * 0.42, 7)), fase);

    F.dim.value = chega(F.dim.value, S.dimT, S.dimT < F.dim.value ? 0.09 : 0.2);

    /* a mola: em viagem é a do tema, mais viva; parada para ler, dura e sem balanço */
    const voa = emVoo && U.rel.value < fimDoVoo + 0.1,
      parada = S.firme && !voa,
      zt = Math.min(0.85, Math.max(0.5, f.c / (2 * Math.sqrt(f.k))));
    U.k.value = chega(U.k.value, parada ? Math.max(f.k, 64) : (f.k * (voa ? 2.5 : 1)) / Math.pow(flu, 0.9), 0.2);
    U.z.value = chega(U.z.value, parada ? 0.8 : voa ? Math.max(0.6, Math.min(0.72, zt)) : zt, 0.2);
    U.w.value = chega(U.w.value, parada ? f.w * 0.15 : f.w * flu, 0.3);
    U.up.value = parada ? 0 : f.u;

    /* a matéria e as cores do tema */
    F.m.value = Tema.mat;
    F.es.value = chega(F.es.value, Tema.esc / Math.sqrt(0.35 + 0.65 * parte), 0.16);
    /* na explosão os quadradinhos cheios cobririam a tela de branco no escuro, um clarão: enquanto estão espalhados, só um em sete */
    const espalhada = U.modo.value === 4 && emVoo && U.rel.value < U.dura.value * 0.72;
    F.ralo.value = chega(F.ralo.value, espalhada ? 1 : 0, espalhada ? 0.03 : 0.16);
    F.fino.value = chega(F.fino.value, S.fino, 0.3);
    F.luz.value = chega(F.luz.value, Tema.claro ? 1 : 0, 0.16);
    if (cores !== Tema.c[1] + Tema.c[2]) {
      cores = Tema.c[1] + Tema.c[2];
      tintaAlvo.fromArray(Tema.hex(Tema.c[1]));
      corAlvo.fromArray(Tema.hex(Tema.c[2]));
    }
    const troca = still ? 1 : 1 - Math.exp(-dt / 0.14);
    F.ink.value.lerp(tintaAlvo, troca);
    F.own.value.lerp(corAlvo, troca);

    /* a câmera: em viagem volta para a frente; a forma pronta espera ser lida e só então gira */
    if (still) for (const e of [camera.rx, camera.ry, camera.py]) e.v = e.para;
    else {
      if (!pega) {
        if (giro.on && !emVoo) {
          const y = camera.ry;
          if (giro.vai && Math.abs(y.v) > giro.lim - 0.12) giro.auto = -Math.sign(y.v) * Math.abs(giro.auto);
          giro.v = aproxima(giro.v, giro.auto * ritmoDaVida, 0.8, dt);
          y.v += giro.v * dt;
          y.d = giro.v;
          if (giro.lim && Math.abs(y.v) > giro.lim) y.v = aproxima(y.v, Math.sign(y.v) * giro.lim, 0.2, dt);
        } else {
          levar(camera.ry, 5.5, dt);
          giro.v = 0;
        }
        if (performance.now() - giro.sol > 1800) levar(camera.rx, giro.on && !emVoo ? 2.5 : 5.5, dt);
      }
      levar(camera.py, 6, dt);
    }
    S.px = chega(S.px, U.offB.value.x, 0.16);
    paralaxe = chega(paralaxe, still ? 0 : S.par, 0.2);
    olhoX = chega(olhoX, mx - 0.5, 0.22);
    olhoY = chega(olhoY, 0.5 - my, 0.22);

    /* a mão: o rastro a segue com atraso, e o vento é a velocidade dela, que pega depressa e larga devagar */
    {
      const m = U.mao.value,
        vx = tem ? (maoX - antesX) / dt : 0,
        vy = tem ? (maoY - antesY) / dt : 0,
        q = Math.hypot(vx, vy),
        forca = S.agita && !leve && !still ? Math.min(1, q / MAO_CHEIA) : 0,
        v = U.vento.value;
      antesX = maoX;
      antesY = maoY;
      m.x = maoX;
      m.y = maoY;
      m.z = aproxima(m.z, maoX, MAO_RASTRO_S, dt);
      m.w = aproxima(m.w, maoY, MAO_RASTRO_S, dt);
      if (q > 0.01) {
        ventoX = aproxima(ventoX, (vx / q) * forca, MAO_PEGA_S, dt);
        ventoY = aproxima(ventoY, (vy / q) * forca, MAO_PEGA_S, dt);
      } else {
        ventoX = aproxima(ventoX, 0, MAO_LARGA_S, dt);
        ventoY = aproxima(ventoY, 0, MAO_LARGA_S, dt);
      }
      const cheia = forca * S.forca * Math.min(1.6, (f.f / 3.2) * Math.pow(flu, 0.5));
      v.set(ventoX, ventoY, aproxima(v.z, cheia, cheia > v.z ? MAO_PEGA_S : MAO_LARGA_S, dt));
      U.anel.value.z += dt;
      const j = U.junta.value,
        h = press ? Math.min(1, Math.max(0, (performance.now() - press - 140) / 700)) : 0;
      if (h) j.set(maoX, maoY, h * S.forca);
      else j.z = chega(j.z, 0, 0.11);
    }

    pontos.position.set(S.px, camera.py.v, 0);
    pontos.rotation.set(camera.rx.v, camera.ry.v, 0);
    U.pv.value.copy(pontos.position);
    U.Mr.value.setFromMatrix4(rot.makeRotationFromEuler(pontos.rotation));
    if (still) U.salta.value = 1;
    simular(Math.max(0.002, dt));
    if (U.salta.value && !still) U.salta.value = 0;

    cam.position.set(olhoX * 0.5 * paralaxe, olhoY * 0.3 * paralaxe, 10);
    cam.lookAt(0, 0, 0);
    R.setRenderTarget(null);
    R.clear();
    R.render(cena, cam);
    /* foi parando e parou: dorme com a cena na tela */
    if (S.repousa && ritmoDaVida < 0.01 && !U.voo.value && acordado > 3) S.dorme = true;
  };

  /* ---------- o laço ---------- */
  let dorme = false,
    pedirQuadro = () => {};
  /* Dormindo não há laço nenhum: nem o pedido de quadro. Acordar o religa. */
  Object.defineProperty(S, 'dorme', {
    get: () => dorme,
    set: (v) => {
      if (v === dorme) return;
      dorme = v;
      if (!v) {
        acordado = 0;
        pedirQuadro();
      }
    },
  });
  const cuidar = (f) => {
    try {
      f();
    } catch (e) {
      if (S.erro) return;
      S.erro = e;
      console.error(e);
    }
  };
  S.run = (fn) => {
    if (still) {
      relogio = window.setInterval(() => {
        if (dorme) return;
        cuidar(() => fn(0.016));
        cuidar(() => S.tick(0.016));
      }, 120);
      return;
    }
    let ritmo = criarRitmo({ q: dpr, minimo: Math.min(dpr, 0.75) }),
      antes = 0,
      pula = false;
    const r = () => {
      quadro = 0;
      if (!vivo || dorme) return;
      pedirQuadro();
      const agora = performance.now(),
        faz = agora - antes;
      if (leve && faz < 14) return;
      /* ninguém mexe há um tempo: 30 quadros por segundo bastam, e a bateria agradece */
      const calma = S.calma && faz < 250;
      if (calma && faz < 30) return;
      if (ritmo.meio && (pula = !pula)) return;
      const q = calma ? 0 : ritmo.quadro(faz);
      antes = agora;
      /* engasgou mesmo na resolução mínima: menos pontos primeiro; pular quadros só se nem isso resolver */
      if (ritmo.meio && parte === 1) {
        parte = POUCOS;
        geo.setDrawRange(0, Math.round(N * parte));
        ritmo = criarRitmo({ q: R.getPixelRatio(), minimo: R.getPixelRatio() });
      } else if (q) {
        R.setPixelRatio(q);
        S.size();
      }
      const dt = Math.min(PASSO_MAX_S, Math.max(0.001, faz / 1000));
      cuidar(() => fn(dt));
      cuidar(() => S.tick(dt));
    };
    pedirQuadro = () => {
      if (!quadro && vivo) quadro = requestAnimationFrame(r);
    };
    pedirQuadro();
  };
  /* a placa caiu e voltou (celular em segundo plano): os pontos perderam o lugar e renascem na forma, sem viagem */
  ouvir(cv, 'webglcontextrestored', () => {
    U.voo.value = 0;
    U.salta.value = 1;
    S.dorme = false;
  });

  /* ---------- para as formas ---------- */
  S.mk = () => ({ p: new Float32Array(N * 4), c: new Float32Array(N) });
  S.set = (s, i, x, y, z, w = 0, c = 0) => {
    s.p[i * 4] = x;
    s.p[i * 4 + 1] = y;
    s.p[i * 4 + 2] = z;
    s.p[i * 4 + 3] = w;
    s.c[i] = c;
  };
  /* a tela fechou: para o laço, solta os ouvintes e devolve a placa de vídeo */
  S.encerra = () => {
    if (!vivo) return;
    vivo = false;
    corta.abort();
    clearInterval(relogio);
    clearTimeout(trocaParada);
    cancelAnimationFrame(quadro);
    for (const t of [E0, E1, partida, tG, tDe, tPara, tCor, F.L.value, geo, pontos.material]) t.dispose();
    quad.geometry.dispose();
    mConta.dispose();
    mPartida.dispose();
    R.dispose();
    R.forceContextLoss();
  };
  return S;
}
