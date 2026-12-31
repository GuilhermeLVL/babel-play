/* A coroa de uma gota: ela respira, as gotas do alto sobem e descem devagar, e os anéis correm pela água. */
if(mapa>.88){fundo=.75;q.y+=(.055*sin(t*.8+q.x*2.4)-.01)*(1.+vz*1.5);q.x+=.010*sin(t*.6+q.x*5.);return vec4(q,W.w*1.2,co);}
if(mapa>.45){fundo=.5;float h=max(0.,q.y+.30);q.y+=h*(.055*sin(t*.8)+vz*.16);q.x*=1.+h*(.05*sin(t*.8+.6)+vz*.08);q.x+=.006*sin(q.y*14.-t*2.1);return vec4(q,W.w*(.9+.25*sin(q.y*9.-t*1.6)),co);}
vec2 v=(q-vec2(0.,-.29))*vec2(1.,3.);float l=length(v),o=sin(l*19.-t*2.6);fundo=.25+.35*smoothstep(-.2,-.7,q.y);
q.y+=o*(.007+vz*.018);q.x+=.004*sin(q.y*46.+t*1.8);return vec4(q,W.w*(.80+.42*o+vz*.5*o),co);
