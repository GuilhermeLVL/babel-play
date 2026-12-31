/* O livro aberto: as páginas se abrem em leque e respiram, e as folhas soltas planam. */
if(mapa>.9){fundo=.9;float k=step(0.,q.x);q=giraEm(q,k>.5?vec2(1.06,.55):vec2(-1.08,.34),.10*sin(t*.55+k*2.));q+=vec2(.05*sin(t*.42+k),.040*sin(t*.7+k*2.4));return vec4(q,W.w,co);}
if(mapa>.72){fundo=.7;q.y+=.018*sin(q.x*9.+t*1.5)*smoothstep(-.45,-.9,q.x);return vec4(q,W.w*(1.+.2*sin(q.x*12.+t*2.)),co);}
vec2 S=vec2(-.226,-.438);float an=atan(q.y-S.y,q.x-S.x),k=max(0.,mapa-.18);fundo=.35+.5*mapa;q=giraEm(q,S,k*(.085*sin(t*.62+an*2.2)+.05*vz*sin(t*3.+an*4.)));
return vec4(q,W.w*(.90+.30*exp(-sq((an-mix(-.2,3.3,fract(t*.09)))*3.))),co);
