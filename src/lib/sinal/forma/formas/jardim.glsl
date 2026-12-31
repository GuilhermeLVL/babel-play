/* A peônia respira, as folhas balançam no vento e o beija-flor paira, com as asas tão depressa que viram borrão. */
if(mapa>.72){fundo=.85;vec2 o=vec2(.045*sin(t*.62)+.012*sin(t*2.1),.030*sin(t*.9+.8));if(mapa>.94)q=giraEm(q,vec2(1.00,.20),.26*sin(t*21.+(c-.5)*1.5)-.05);return vec4(q+o,W.w*1.08,co);}
float l=length(q*vec2(1.,1.1));if(mapa<.2){fundo=.62;q*=1.+.022*sin(t*.75-l*5.)+vz*.05*(1.-l);if(d<.62*smoothstep(.62,.12,l))co=2.;return vec4(q,W.w*(.93+.20*sin(l*11.-t*.9)),co);}
fundo=.30;q=giraEm(q,vec2(sign(q.x)*.25,-.60),(mapa-.25)*.11*sin(t*.8+q.x*1.9)+(mapa-.25)*.04*sin(t*1.9+q.x*4.));
if(d>.988){float f=fract(t*.05+c);q+=vec2(.5*f+.05*sin(f*13.),.26*f);return vec4(q,sin(f*3.14159)*.9,2.);}
return vec4(q,W.w*(.90+.18*sin(q.x*4.+q.y*2.-t*.8)),co);
