/* Ela voa até a mão e pousa; o toque a espanta, e ela volta. */
float c=impulso(2.8);vec2 v1=T*.86*Tf;v1=mix(v1,vec2(1.25*sin(K.z*2.3+1.),.34*sin(K.z*4.1)+.12),c);p.xy=p.xy*(1.-.34*Tf-.26*c*(1.-Tf))+v1;p.y+=.03*sin(t*5.)*Tf;
