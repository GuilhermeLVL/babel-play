/* O fliperama: na tela, a nave voa entre as estrelas; o letreiro e os botões acendem em volta. */
fundo=.45;if(mapa>.85){q+=vec2(.050*sin(t*.9)+.012*sin(t*2.3),.022*sin(t*1.6));return vec4(q,W.w*1.3,co);}
if(mapa>.4&&mapa<.6&&co<.5){fundo=.3;float y0=-.075,y1=.285,g1=mix(.35,.9,fract(floor(q.x*16.)*.37));q.y=y0+mod(q.y-y0-t*.055*g1*(1.+vz*4.),y1-y0);return vec4(q,W.w*(.95+.5*sin(t*3.+floor(q.x*16.)*2.7)),co);}
if(mapa>.12)return vec4(q,W.w*(.80+.40*step(.1,sin(t*2.2-q.x*9.))+vz*.5),co);
float bt=exp(-sq((q.y+.215)*16.))*step(-.10,q.x);return vec4(q,W.w*(.94+bt*.7*sin(t*3.1+floor(q.x*15.)*1.9)+.10*sin(q.y*7.-t*.9)),co);
