/* O rádio antigo: as ondas saem dos dois lados, o mostrador aceso respira e a tela do alto-falante treme com a voz. */
if(mapa>.75){fundo=.75;float s=sign(q.x);vec2 z=vec2(abs(q.x)-.50,q.y);float l=length(z),o=pow(.5+.5*sin(l*15.-t*3.4),3.);q+=vec2(s,0.)*z.x/l*o*.030+vec2(0.,z.y/l*o*.030);return vec4(q,W.w*(.30+1.25*o*(1.+vz)),co);}
fundo=.45;if(mapa>.3){vec2 z=q-vec2(.42,-.03);return vec4(q,W.w*(.86+.18*sin(t*1.3-length(z)*9.)+vz*.6),co);}
vec2 A=q-vec2(-.39,-.02);float al=step(abs(A.x),.33)*step(abs(A.y),.38);q+=A/(length(A)+.05)*al*(.004*sin(length(A)*30.-t*5.)+vz*.035*sin(length(A)*22.-t*14.));
return vec4(q,W.w*(.92+.20*al*sin(length(A)*18.-t*3.)),co);
