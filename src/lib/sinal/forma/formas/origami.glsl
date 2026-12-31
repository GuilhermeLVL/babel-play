/* O tsuru voa parado no ar: as asas sobem e descem inteiras, sem dobrar o papel, e os dois menores seguem atrás. */
if(mapa>.65){float k=step(.9,mapa);fundo=.12;vec2 C=k>.5?vec2(.88,.35):vec2(-.18,.526);vec2 z=q-C;z.y+=abs(z.x)*.45*sin(t*2.6+k*1.3);q=C+z+vec2(.055*sin(t*.5+k*2.),.035*sin(t*.8+k));return vec4(q,W.w,co);}
fundo=.62;float x=q.x+.18,ba=sin(t*1.25);q.y+=pow(abs(x),1.4)*.13*(ba+vz*sin(t*5.))-.022*ba;q.x-=abs(x)*x*.03*ba;q=giraEm(q,vec2(-.18,-.2),.018*sin(t*.6));
return vec4(q,W.w*(.88+.34*exp(-sq((q.x*.8-q.y*.5-sin(t*.42)*1.5)*2.6))),co);
