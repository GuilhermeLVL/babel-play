/* O deserto ao pôr do sol: o vento levanta areia da crista, a duna escorre e o ar quente treme na beira do sol. */
if(mapa<.15){fundo=.10;float h=smoothstep(.45,.08,q.y);q.x+=.008*sin(q.y*52.-t*2.4)*h;return vec4(q,W.w*(.96+.10*sin(q.y*26.-t*1.1)*h+vz*.4),co);}
fundo=.30+.6*smoothstep(.2,-.7,q.y);if(mapa>.6&&d>.62){float f=fract(t*(.10+.10*c)*(1.+vz)+a);q+=vec2(.34*f,.060*sin(f*2.6)+.030*sin(f*9.+q.x*5.)*f)*(.4+b);return vec4(q,W.w*(1.-f)*(.4+.9*f+.4),co);}
float f=fract(t*.10+c);q+=vec2(.022,-.010)*(f-.5);return vec4(q,W.w*(.45+.80*sin(f*3.14159))*(.92+.22*sin(q.x*5.+q.y*9.-t*.8)),co);
