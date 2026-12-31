/* O lago de Giverny: a água corre em riscos, as folhas boiam, o chorão balança e a ponte só se mexe no reflexo. */
if(mapa>.85){fundo=.80;float h=.75-q.y;q.x+=h*(.040*sin(t*.65+q.x*2.2)+.012*sin(t*1.5+q.x*7.+q.y*4.))*(1.+vz);return vec4(q,W.w*(.92+.14*sin(q.y*8.+t*.7)),co);}
if(mapa>.52){fundo=.55;float k=floor(q.x*3.);q+=vec2(.010*sin(t*.5+q.x*2.),.009*sin(t*.9+q.x*3.+q.y*2.));return vec4(q,W.w*(.95+.12*sin(t*.8+q.x*4.)),co);}
if(mapa>.2){fundo=.38;q.x+=(.012*sin(q.y*55.-t*1.4)+.006*sin(q.y*23.+t*.9))*(1.+vz*2.);return vec4(q,W.w*(.85+.45*sin(q.y*48.+q.x*3.-t*1.5)),co);}
fundo=.25;return vec4(q,W.w*(co>1.5?1.05+.18*sin(t*.9+q.x*5.):.95),co);
