/* A mão entra na frente da luz e faz sombra no resto do caminho dela; o toque estoura o clarão. */
vec2 A0=vec2(-.087,.117),dm=T-A0,dp=p.xy-A0;float g1=abs(atan(dp.y,dp.x)-atan(dm.y,dm.x));float so=(1.-smoothstep(.050,.085,g1))*smoothstep(-.02,.04,length(dp)-length(dm))*step(.02,p.x)*step(.10,dm.x)*Tf;p.z*=1.-.92*so;p.z*=1.+1.4*perto(p.xy,.10)+.9*impulso(.5)*step(-.05,p.x);
