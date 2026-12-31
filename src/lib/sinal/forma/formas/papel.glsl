/* A carta: a pena trabalha na ponta do traço e a tinta fresca brilha por onde ela acabou de passar. */
float w=fract(t*.075);if(mapa>.8){fundo=.8;q=giraEm(q,vec2(.262,-.40),.045*sin(t*1.9)*(.6+.4*sin(t*.7))+.02*sin(t*4.1)*(.4+vz));return vec4(q,W.w*(.95+.12*sin(q.y*9.-t)),co);}
if(mapa>.3){fundo=.5;float br=exp(-sq((q.x-mix(-1.2,.5,w))*5.));q+=vec2(sin(t+b*P),cos(t*.9+c*P))*.0022;q.y+=vz*.05*sin(q.x*14.-t*7.);return vec4(q,W.w*(.95+.75*br),1.);}
fundo=.38;float cu=smoothstep(.2,-.7,q.y)*smoothstep(1.,-.2,abs(q.x));q.y+=.010*sin(t*.6+q.x*2.)*cu;return vec4(q,W.w,co);
