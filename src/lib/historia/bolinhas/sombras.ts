/**
 * AS SOMBRAS DAS BOLINHAS (WebGL 2). Cada bolinha sabe a peça do corpo a que pertence, tem um atraso só dela, pega luz e
 * faz o caminho até a cena seguinte. O índice `s` diz de que cena se fala: 0 a que está (ou sai), 1 a que chega.
 */
const COMUM = /* glsl */ `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
in vec2 p;in vec4 c;in vec2 q;in vec2 n;in vec4 r;in float z;
#ifdef VIAGEM
in vec2 p2;in vec4 c2;in vec2 q2;in vec2 n2;in vec4 r2;in float z2;
#endif
uniform sampler2D BN0,BN1;
uniform float tp,atraso,vivo,voz,apagada;
uniform vec4 loc[24],pv[24],rola[24],org[24];uniform vec2 base[24];
uniform vec4 cam[2],luz[2],ecra[2],borda[2];uniform vec2 centro[2];uniform vec3 corLuz[2],ambiente[2];
/* x: é noite; y: lugar fechado (a parede só aparece perto da luz); z: pontos da tela por ponto da cena; w: tem raios de sol */
uniform vec4 jeito[2];
uniform vec4 olhoA,olhoB;uniform vec3 boca;uniform float pisca,fala;uniform vec2 desloc;
uniform vec4 mom[4],momT[4];uniform vec3 dedo;uniform vec4 feixe;uniform vec3 destaque;
out vec4 vc;out float vr,vm;
float hs(float a){return fract(sin(a*12.9898)*43758.5453);}
vec4 bn(int s,int b,int l){return s==0?texelFetch(BN0,ivec2(b,l),0):texelFetch(BN1,ivec2(b,l),0);}
/* a mesma conta de articulações do esqueleto, da ponta para a raiz; h é a linha onde começa a pose de tantos ms atrás */
vec2 pose(int s,vec2 p,vec4 r,int h){
 for(int k=0;k<4;k++){float q=k==0?r.x:k==1?r.y:k==2?r.z:r.w;if(q<1.)break;int b=int(q);float w=fract(q)*1.002;
  vec4 a=bn(s,b,h),c=bn(s,b,h+1),e=bn(s,b,h+2),o=bn(s,b,h+4);vec2 z=p;
  float t=(a.z+c.x*sin(c.y-c.z*w))*w,C=cos(t),N=sin(t);vec2 d=(p-a.xy)*mix(vec2(1.),e.zw,w);
  p=a.xy+vec2(C*d.x-N*d.y,N*d.x+C*d.y)+e.xy*w;
  p+=o.xy*w*vec2(sin(c.w+z.x*o.z+z.y*o.w),sin(c.w*1.13+z.x*o.z*1.4+1.3));}
 return p;}
/* quase todas grudadas no corpo; algumas ficam para trás e desenham o movimento */
vec2 ossos(int s,vec2 p,vec4 r,float g){float h=clamp(g*g*g*g*g*3.*atraso,0.,2.98);int i=int(h);vec2 a=pose(s,p,r,i*6);
 return h<.02?a:mix(a,pose(s,p,r,i*6+6),h-float(i));}
/* a pálpebra: as bolinhas do olho descem e viram a linha do cílio */
void olho(vec4 e,inout vec2 p,inout float ra){if(e.z<=0.||pisca<.02)return;vec2 d=(p-e.xy)/e.zw;if(length(d)>1.)return;
 float y=mix(-1.05,.42,pisca)-.28*d.x*d.x;if(d.y<y){p.y=e.y+y*e.w;ra=min(ra,.62);}}
/* os momentos fortes do texto: 1 salta, 2 é sugado, 3 onda, 4 suspiro, 5 corrente de ar */
void momento(vec4 m,vec4 k,float g,float g2,inout vec2 h,inout float ra){
 if(m.w<=0.||m.z>=k.w)return;float u=m.z/k.w,e=sin(3.14159*pow(u,.6));vec2 d=h-m.xy;float l=length(d)+.01;
 if(k.x>2.5&&k.x<3.5||k.x<1.5){float f=exp(-pow((l-m.z*430.)/34.,2.))*m.w*exp(-m.z*2.);h+=d/l*f*13.;ra*=1.+.4*f;if(k.x>1.5)return;}
 float perto=smoothstep(k.z,k.z*.45,l),eu=perto*(g2<k.y?1.:.10)*m.w;
 if(k.x<1.5){h+=eu*e*(d/l*(26.+46.*g)+vec2(0.,-18.));ra*=1.+.8*eu*e;}
 else if(k.x<2.5){float a=e*eu*(1.6+1.5*g),C=cos(a),N=sin(a);h=m.xy+vec2(C*d.x-N*d.y,N*d.x+C*d.y)*(1.-.82*min(1.,eu)*e);}
 else if(k.x<4.5){float b=smoothstep(k.z*2.4,0.,l)*m.w*e;h+=d*.07*b;ra*=1.+.12*b;}
 else h+=eu*e*vec2(40.+90.*g,-16.*sin(h.x*.03+m.z*5.+g*4.));}
/* onde a bolinha está: xy na tela (-1 a 1), z o raio em pontos da tela, w o quanto aparece */
vec4 lugar(int s,float id,vec2 p,vec4 c,vec2 q,vec2 n,vec4 r,float z,out vec4 cor){
 int t=int(q.x+.5),k=int(q.y+.5)+s*12;float g=hs(id),g2=hs(id+7.7),ra=c.a*5.1;vec3 C=c.rgb;bool noite=jeito[s].x>.5,parede=t==5&&jeito[s].y>.5;
 if(s==0&&t==0&&r.x>=1.){olho(olhoA,p,ra);olho(olhoB,p,ra);}
 if(s==0&&boca.z>0.&&fala>.02&&r.x>=1.){vec2 d=(p-boca.xy)/(boca.z*vec2(1.3,1.4));float m=smoothstep(1.,.2,length(d));if(m>0.){p.y+=sign(d.y+.001)*m*fala*boca.z*.42;C=mix(C,vec3(.42,.08,.09),m*fala);ra*=1.+.25*m*fala;}}
 if(t==4){p.x+=vivo*(2.6*sin(p.y*.11+tp*1.1)+1.4*sin(p.y*.23-tp*.7+g*2.));p.y+=vivo*.8*sin(tp*1.6+p.x*.05);}
 vec2 w=p;
 if(rola[k].z>0.)w.x=mod(p.x-base[k].x-rola[k].x,rola[k].z)+base[k].x;
 if(rola[k].w>0.)w.y=mod(p.y-base[k].y-rola[k].y,rola[k].w)+base[k].y;
 if(r.x>=1.){w=ossos(s,vec2(w.x,-w.y),r,t==0?g*.75:g);w.y=-w.y;}
 float A=cos(loc[k].w),B=sin(loc[k].w);vec2 h=(w-pv[k].xy)*loc[k].z*vec2(pv[k].w,1.);
 h=vec2(A*h.x-B*h.y,B*h.x+A*h.y)+pv[k].xy+loc[k].xy;if(s==0)h+=desloc;
 vec2 N=vec2(A*n.x*pv[k].w-B*n.y,B*n.x*pv[k].w+A*n.y);
 /* nascer: vem em espiral de um ponto e se ajeita no lugar */
 float ju=org[k].z,vis=1.;
 if(ju<1.){float e=smoothstep(g*.55,g*.55+.45,ju);vec2 v=h-org[k].xy;float an=(1.-e)*(2.4+g2*2.);v=vec2(cos(an)*v.x-sin(an)*v.y,sin(an)*v.x+cos(an)*v.y);
  h=org[k].xy+v*e;vis*=smoothstep(0.,.12,ju-g*.3);ra*=.4+.6*e;}
 ra*=loc[k].z;vis*=org[k].w;
 float fa=t==5?1.6:t==3?.5:.22;h+=vivo*fa*vec2(sin(tp*(.6+g)+g2*40.),cos(tp*(.5+g2)+g*40.));
 for(int i=0;i<4;i++)momento(mom[i],momT[i],g,g2,h,ra);
 {vec2 d=h-dedo.xy;float l=length(d)+.01,f=dedo.z*smoothstep(74.,0.,l);h+=d/l*f*30.;ra*=1.+f*.25;}
 float Z=z+pv[k].z;vec4 ca=cam[s];float sc=(10.-Z)/10.*10./(10.-Z-(ca.z-1.)*Z*1.1);
 vec2 u=(h-centro[s])*sc-ca.xy*(1.+Z*.1);A=cos(ca.w);B=sin(ca.w);u=vec2(A*u.x-B*u.y,B*u.x+A*u.y);
 /* a luz: o lado virado para ela clareia e a bolinha encolhe; o outro escurece e engorda, como na retícula */
 vec2 L=luz[s].xy-h;float dl=length(L),dif=dot(N,L/(dl+1.)),q2=1./(1.+dl*dl/(luz[s].z*luz[s].z)*2.4);
 if(t!=5)C*=1.+.30*dif*(t==0?1.6:1.);if(t==0)C+=max(dif,0.)*.10*corLuz[s];
 /* em lugar fechado só a parede se apaga longe da luz; quem está na cena se lê sempre */
 if(jeito[s].y>.5&&!parede)C*=.96+.40*q2*luz[s].w;
 else if(noite||parede){C*=ambiente[s]*(parede?.62:.9)+corLuz[s]*q2*luz[s].w*(parede?1.55:1.25);
  if(noite&&t==0)C+=vec3(.035,.045,.08)+.10*corLuz[s]*q2*max(dif+.2,0.);if(parede)ra*=mix(.58,1.1,clamp(q2*1.5,0.,1.));}
 if(jeito[s].w>.5){vec2 e=h-feixe.xy;float y=abs(e.x*sin(feixe.z)-e.y*cos(feixe.z)+30.*sin(tp*.3))/95.;y=abs(fract(y*.5+.25)-.5)*2.;
  float fx=smoothstep(.62,.95,y)*smoothstep(460.,60.,length(e-vec2(cos(feixe.z),sin(feixe.z))*160.));C+=fx*vec3(.17,.12,.02)*(noite?.5:1.);ra*=1.+.10*fx;}
 if(t==4){float b=smoothstep(.75,.98,sin(p.x*.05+tp*1.4+sin(p.y*.35)*2.+g*1.2)*.5+.5);C=mix(C,vec3(1.,.98,.88)*(noite?.6:1.),b*.75);ra*=1.+.2*b;}
 if(t==1&&noite)C*=1.+.12*sin(tp*3.+g*6.)*vivo;
 ra*=(1.-.10*dif*step(float(t),2.5))*(1.+voz*.10*step(.8,g));
 C*=apagada;ra*=.55+.45*apagada;
 vec2 e=vec2(u.x*ca.z/ecra[s].x+ecra[s].z,-u.y*ca.z/ecra[s].y+ecra[s].w);
 /* a cena não acaba numa linha: na beirada as bolinhas rareiam e somem no papel */
 float asp=ecra[s].x/ecra[s].y,onda=.05*sin(e.x*6.+e.y*3.)+.04*sin(e.y*9.-e.x*4.+1.7)+.03*sin(e.x*17.);
 vec2 canto=max(vec2(0.),.46-vec2(min(e.x-borda[s].x,borda[s].y-e.x)*asp,min(e.y-borda[s].z,borda[s].w-e.y)));float f=.46-length(canto)+onda-.06;ra*=smoothstep(0.,.05,f-g*g*.26);
 cor=vec4(C,1.);float R=ra*sc*ca.z*jeito[s].z;vis*=smoothstep(.12,.45,R);
 return vec4(e,R,vis);}
`;

const BOLINHA = /* glsl */ `#version 300 es
precision highp float;in vec4 vc;in float vr,vm;out vec4 o;
void main(){vec2 d=(gl_PointCoord-.5)*(2.*vr*(1.+.5*max(vm,0.))+2.);float l=length(d),a=clamp(vr+.5-l,0.,1.);
 if(vm>.01)a=mix(a,smoothstep(vr*1.45,vr*.35,l)*.85,vm);if(a<.01)discard;vec3 c=vc.rgb;
 /* de perto, bolinha é bolinha: um tico de volume (vm < 0 é a sombra de papel, lisa) */
 float g=vm<0.?0.:smoothstep(3.,8.,vr);if(g>0.){vec2 e=d/vr;c*=1.+g*.16*dot(e,normalize(vec2(-.6,-.8)));c+=g*.22*smoothstep(.42,.0,length(e-vec2(-.36,-.40)));}
 a*=vc.a;o=vec4(c*a,a);}`;

/** A cena parada no lugar. Com `papel`, desenha antes a sombra de papel: um disco maior que tapa o que passa atrás. */
export const PONTOS = {
  atributos: ['p', 'c', 'q', 'n', 'r', 'z'],
  v: `${COMUM}uniform float foco,papel;uniform vec3 papelC;uniform vec3 tinge;
void main(){vec4 a=lugar(0,float(gl_VertexID),p,c,q,n,r,z,vc);vc.a=a.w;vr=a.z;vm=foco;
 if(papel>.001){float t=q.x;vc.a*=papel;vc.rgb=mix(papelC,vc.rgb,t<.5?tinge.y:t<2.5?tinge.x:tinge.z);vr=a.z*1.5+.45*jeito[0].z;vm=-1.;}
 gl_Position=vec4(a.xy,0,1);if(a.w<=0.)gl_Position=vec4(9);gl_PointSize=2.*vr*(1.+.5*max(vm,0.))+2.;}`,
  f: BOLINHA,
};

/**
 * A viagem: cada bolinha da cena que sai vira uma da cena que chega. `modo`: 0 vento, 1 tragada por um ponto, 2 a onda da
 * voz (um dos lados é a fila de som), 3 chuva, 4 mergulho, 5 fumaça que sobe, 6 redemoinho de cartas, 7 onda do mar.
 */
export const VIAGEM = {
  atributos: ['p', 'c', 'q', 'n', 'r', 'z', 'p2', 'c2', 'q2', 'n2', 'r2', 'z2'],
  v: `${COMUM.replace('#version 300 es', '#version 300 es\n#define VIAGEM')}uniform float k,modo,onda;uniform vec2 alvo;uniform vec3 corOnda;
float ez(float x){x=clamp(x,0.,1.);return x<.5?4.*x*x*x:1.-pow(-2.*x+2.,3.)/2.;}
vec2 gira(vec2 d,float a){return vec2(cos(a)*d.x-sin(a)*d.y,sin(a)*d.x+cos(a)*d.y);}
vec4 fio(float id){float g=hs(id),g2=hs(id+3.1),x=g*2.3-1.15,e=exp(-x*x*2.2);
 float y=(sin(x*9.+tp*3.1)*.55+sin(x*17.-tp*4.3)*.3+sin(x*31.+tp*6.)*.15)*(.10+.30*onda)*e+(g2-.5)*(.012+.07*e)*(.4+1.6*hs(id+9.));
 return vec4(x,y*1.1+ecra[1].w,(1.2+1.4*g2*g2)*jeito[1].z*.6,1.);}
void main(){float id=float(gl_VertexID),g=hs(id+1.3),g2=hs(id+5.9),asp=ecra[1].x>0.?ecra[1].y/ecra[1].x:1.;asp=1./asp;
 vec4 ca=vec4(0),cb=vec4(0),a,b;
 b=lugar(1,id,p2,c2,q2,n2,r2,z2,cb);
 if(modo>1.5&&modo<2.5){a=fio(id);ca=vec4(mix(corOnda,destaque,step(.88,g2)),1.);}else a=lugar(0,id,p,c,q,n,r,z,ca);
 vec2 A=a.xy*vec2(asp,1.),B=b.xy*vec2(asp,1.),P=B;float e,m;
 if(modo<.5){float at=(a.x*.5+.5)*.34+g*.22;e=ez((k-at)/.44);m=sin(e*3.14159);vec2 M=mix(A,B,e),q=M*1.5;
  P=M+m*(vec2(.20+.35*g,.10*sin(q.x*3.+g2*4.)+.24*(g2-.45))+.13*vec2(sin(q.y*4.+tp),cos(q.x*4.-tp)));}
 else if(modo<1.5){vec2 T=alvo*vec2(asp,1.);float at=clamp(length(A-T)*.16,0.,.3)+g*.05;float u=ez((k-at)/.34),v=ez((k-.50-g*.16)/.34);
  vec2 I=T*(1.-smoothstep(.35,.6,k))+gira(A-T,u*u*(4.2+1.5*g))*(1.-u),w=gira(B,(1.-v)*(1.6+g2))*v;P=k<.5+g*.16?I:w;e=v;m=max(u*(1.-v),0.)*.6;}
 else if(modo<2.5){float at=g*.28+abs(b.x)*.16;e=ez((k-at)/.52);m=sin(e*3.14159);P=mix(A,B,e)+m*vec2(.16*sin(B.y*5.+g*6.),.20*(g2-.5));}
 else if(modo<3.5){float at=g*.42+(.5-.5*a.y)*.10;e=ez((k-at)/.46);m=sin(e*3.14159);P=mix(A,B,e)+m*vec2(.10*sin(g2*20.+tp),-.55-.35*g);}
 else if(modo>4.5&&modo<5.5){float at=(.5+.5*b.y)*.26+g*.20;e=ez((k-at)/.52);m=sin(e*3.14159);P=mix(A,B,e)+m*vec2(.16*sin(P.y*5.+tp*1.2+g*4.)+.22*(g2-.5),.34+.42*g);}
 else if(modo>5.5&&modo<6.5){float at=g*.20;e=ez((k-at)/.78);m=sin(e*3.14159);vec2 T=alvo*vec2(asp,1.),M=mix(A,B,e)-T;float r=length(M);P=T+gira(M/max(r,.001),m*(2.6+1.4*g2))*mix(r,.34+.62*g,m*.85);}
 else if(modo>6.5){float at=(.5-.5*b.x)*.36+g*.12;e=ez((k-at)/.50);m=sin(e*3.14159);P=mix(A,B,e)+m*vec2(-.30-.18*g,.26*sin(b.x*4.5-tp*2.)+.12*(g2-.5));}
 else{vec2 T=alvo*vec2(asp,1.);float at=g*.24+.10*smoothstep(1.2,0.,length(A-T));e=ez((k-at)/.60);m=sin(e*3.14159);vec2 M=mix(A,B,e);P=M+(M-T)*m*(.55+.9*g2)+gira(M-T,1.5)*m*.18;}
 vc=mix(ca,cb,e);vc.a=mix(a.w,b.w,e);vr=mix(a.z,b.z,e)*(1.-.25*m);vr=max(vr,m*.4*jeito[1].z);vm=0.;
 gl_Position=vec4(P/vec2(asp,1.),0,1);if(vc.a<=.01)gl_Position=vec4(9);gl_PointSize=2.*vr+2.;}`,
  f: BOLINHA,
};

/** O papel, com o tom da cena; na toca, o escuro abre a partir do buraco. */
export const PAPEL = {
  atributos: ['p'],
  v: /* glsl */ `#version 300 es
in vec2 p;out vec2 u;void main(){u=p;gl_Position=vec4(p,0,1);}`,
  f: /* glsl */ `#version 300 es
precision highp float;in vec2 u;out vec4 o;uniform vec3 alto,baixo,altoB,baixoB,furo;uniform float asp,k,chao;
float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){float y=smoothstep(chao,1.,u.y);vec3 a=mix(baixo,alto,y),b=mix(baixoB,altoB,y),c;
 if(furo.z>0.){vec2 d=(u-furo.xy)*vec2(asp,1.);float r=length(d)+.10*sin(atan(d.y,d.x)*3.+furo.z*5.+length(d)*5.);c=mix(b,a,smoothstep(furo.z*.72,furo.z*1.15,r));}
 else c=mix(a,b,k);
 o=vec4(c+(hs(gl_FragCoord.xy)-.5)*.010,1);}`,
};

/** As bolinhas soltas dos efeitos: lugar, raio, profundidade e cor. */
export const SOLTAS = {
  atributos: ['a', 'c'],
  v: /* glsl */ `#version 300 es
in vec4 a;in vec4 c;uniform vec4 cam,ecra,borda;uniform vec2 centro;uniform float px;out vec4 vc;out float vr,vm;
void main(){float Z=a.w,s=10./(10.-Z-(cam.z-1.)*Z*1.1)*(10.-Z)/10.;vec2 h=(a.xy-centro)*s-cam.xy*(1.+Z*.1);float C=cos(cam.w),N=sin(cam.w);
 h=vec2(C*h.x-N*h.y,N*h.x+C*h.y);vec2 e=vec2(h.x*cam.z/ecra.x+ecra.z,-h.y*cam.z/ecra.y+ecra.w);
 float f=min(min(e.x-borda.x,borda.y-e.x)*ecra.x/ecra.y,min(e.y-borda.z,borda.w-e.y));
 vr=a.z*s*cam.z*px*smoothstep(0.,.12,f);vc=c;vm=clamp((Z-1.6)*.6,0.,.8);gl_Position=vec4(e,0,1);if(vr<.1)gl_Position=vec4(9);gl_PointSize=2.*vr*(1.+.5*vm)+2.;}`,
  f: BOLINHA,
};
