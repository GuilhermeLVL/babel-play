#version 300 es
precision highp float;layout(location=0)in vec4 r;layout(location=1)in vec4 w0;layout(location=2)in vec4 w1;
uniform vec2 R,B,F;uniform float t,e,D,vz,claro,pu,op;uniform int J,M,Q;uniform vec3 ink,ac,ra;uniform vec4 L;uniform vec3 mao;out vec4 cor;
const float P=6.2831853;float g(float a){return a*a*a;}float fim(float x,float l){return 1.-smoothstep(l*.55,l,abs(x));}float sq(float a){return a*a;}
const vec3 ESTRELAS[9]=vec3[9](vec3(1.42,.42,.19),vec3(-.98,.50,.10),vec3(-.62,.30,.085),vec3(-.30,.55,.075),vec3(.18,.52,.085),vec3(.62,.48,.075),vec3(.98,.20,.085),vec3(-.88,-.02,.10),vec3(1.62,.02,.065));
vec2 ceu(vec2 p){vec2 v=vec2(.85,.28*sin(p.x*2.1+.6));vec2 q=p-vec2(-.12,.10);float d2=dot(q,q);v+=vec2(q.y,-q.x)*13.*exp(-d2*7.);q=p-vec2(.52,-.04);d2=dot(q,q);v+=vec2(-q.y,q.x)*15.*exp(-d2*15.);for(int i=0;i<9;i++){vec3 s=ESTRELAS[i];q=p-s.xy;v+=vec2(-q.y,q.x)/s.z*3.4*exp(-dot(q,q)/(s.z*s.z)*.55);}return v+1e-5;}
vec3 rx(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}
vec3 ry(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);}
/* o que é desenho, palavra ou gráfico vive do jeito do tema; vivo=0 é gráfico, que fica parado */
vec4 materia(vec4 w, float vivo){vec2 q=w.xy;float b=r.y,c=r.z,d=r.w,br=w.w*(.62+.55*c),k=w.z<-.5?step(d,.06+.5*smoothstep(.15,1.,sin(q.x*2.2-t*.9))):w.z;q+=(vec2(r.x,b)-.5)*.006*vivo;
 if(vivo<.5)return vec4(q,br,k);
 if(M==1){q+=vec2(.011*sin(q.y*11.+t*1.6),.010*sin(q.x*9.-t*1.3));}
 else if(M==2){br*=.72+1.1*pow(.5+.5*sin(t*1.8+c*90.),9.);if(d>.95){float f=fract(t*.10+c);q+=vec2(b-.5,c-.5)*.5*f;br*=1.-f;}}
 else if(M==3){if(d>.91){float f=fract(t*.12+c);q.y-=f*f*.42;q.x+=(b-.5)*.16*f;br*=1.-f;}}
 else if(M==4){br*=.90+.10*sin(t*11.+q.x*3.)*step(.8,sin(t*.9+q.y*2.));if(d>.72){float h=b*P;q+=vec2(cos(h),sin(h))*.055*c;br*=.42;}}
 else if(M==5){vec2 z=(floor(q/.026)+.5)*.026;q=z+(vec2(b,c)-.5)*.0195;}
 else if(M==6){q.x+=.022*sin(t*1.1+q.y*3.)*(q.y+.62);if(d>.93){float f=fract(t*.10+c);q+=vec2(.34*f+.04*sin(f*9.),.30*f);br*=1.-f;}}
 else if(M==7){vec2 v=normalize(ceu(q*1.3));q+=v*(b-.5)*.034+v*.008*sin(t*1.2+q.x*5.);if(k<.5&&c>.72)k=2.;}
 else if(M==8){br*=.62+1.1*exp(-sq(q.x*.8+q.y*.5-sin(t*.5)*1.2)*8.);}
 return vec4(q,br,k);}
