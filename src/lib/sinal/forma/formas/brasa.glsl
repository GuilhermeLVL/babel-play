/* A fogueira: a chama corre para cima pelo desenho dela, a brasa pulsa entre as toras e as fagulhas se soltam. */
if(mapa>.93){fundo=.8;float f=fract(t*(.10+.12*c)+a),s=sin(f*3.14159);q+=vec2(.05*sin(f*7.+b*P),.42*f-.10);return vec4(q,W.w*s*1.5,1.);}
if(mapa<.04){fundo=.45;return vec4(q,W.w*(.86+.16*sin(t*3.1+q.x*3.)*sin(t*1.9)),co);}
if(mapa<.2){fundo=.45;return vec4(q,W.w*(.75+.5*sin(t*1.7+q.x*17.+q.y*9.)),co);}
fundo=.55;float h=clamp((q.y+.30)/1.,0.,1.),f=fract(t*(.55+.25*d)*(1.+vz)+c),s=sin(f*3.14159);
q.x+=(.055*sin(q.y*6.-t*2.9)+.022*sin(q.y*15.-t*5.3))*h*(1.+vz);q.y+=(f-.5)*(.05+.17*h)+h*vz*.14;
return vec4(q,W.w*(.35+1.05*s)*(.93+.12*sin(t*9.+q.y*5.)),co);
