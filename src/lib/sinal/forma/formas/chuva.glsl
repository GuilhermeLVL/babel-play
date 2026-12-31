/* Um guarda-chuva esquecido na rua: a chuva cai de verdade pela tela, ele balança no cabo e as poças tremem. */
if(mapa>.88){fundo=.2+.7*d;float f=fract(t*(.75+.5*d)*(1.+vz*.6)+c);q+=vec2(-.35,-.94)*(f-.5)*.42;return vec4(q,W.w*sin(f*3.14159)*1.25,co);}
if(mapa>.55){fundo=.6;q=giraEm(q,vec2(-.16,-.27),.030*sin(t*.8)+.012*sin(t*1.9)+vz*.05*sin(t*4.));return vec4(q,W.w*(.95+.12*sin(q.x*8.-t)),co);}
fundo=.45;float o=0.;for(int i=0;i<4;i++){float k=float(i),n1=t*.42+k*.25,f=fract(n1);vec2 z=fract(sin(vec2(floor(n1)*12.99+k*78.2,floor(n1)*39.3+k*11.1))*437.58);vec2 v=(q-vec2((z.x*2.-1.)*1.05,-.20-.42*z.y))*vec2(1.,3.);o+=exp(-sq((length(v)-f*.42)*22.))*(1.-f);}
q.x+=.005*sin(q.y*60.+t*2.2);q.y+=o*.010;return vec4(q,W.w*(.80+.20*sin(q.y*44.-t*1.7+sin(q.x*5.))+1.3*o),co);
