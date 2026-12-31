/* A Torre de Babel: as nuvens passam por trás e pela frente dela, o mar anda, os barcos balançam e as janelas do andar aceso tremem como vela. */
if(mapa>.8){fundo=.12;q.x+=.075*sin(t*.13+step(0.,q.x)*2.3);q+=vec2(sin(t*.5+q.y*16.+b*P),cos(t*.44+q.x*13.+c*P))*.007;return vec4(q,W.w*(.92+.14*sin(q.x*7.-t*.5)),co);}
if(mapa>.25){fundo=.7;q.y+=.009*sin(q.x*13.+t*1.1);q.x+=.006*sin(t*.7+q.y*9.);return vec4(q,W.w*(.85+.3*sin(q.y*70.-t*1.5)),co);}
fundo=.42;if(co>.5)return vec4(q,W.w*(.80+.42*sin(t*2.3+floor(q.x*13.)*2.1)*sin(t*3.7+q.x*9.)+.3*vz),co);
float luz=exp(-sq((q.y-mix(-.9,.9,fract(t*.055)))*4.5));return vec4(q,W.w*(.90+.55*luz+vz*.4*step(.6,c)),step(d,luz*.35));
