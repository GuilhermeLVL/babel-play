/* A mão tira a chuva do caminho, como um guarda-chuva, e o toque pinga na poça. */
float dx=p.x-T.x,lo=smoothstep(.0,.10,T.y-p.y);if(p.y>-.10)p.x+=dx/(abs(dx)+.05)*exp(-dx*dx*9.)*lo*.16*Tf;p.z*=1.+.7*perto(p.xy,.22);vec2 d2=(p.xy-vec2(K.x,min(K.y,-.28)))*vec2(1.,3.);float c=exp(-sq((length(d2)-K.z*.70)*9.))*max(0.,1.-K.z/2.);p.y+=c*.03;p.z*=1.+1.8*c;
