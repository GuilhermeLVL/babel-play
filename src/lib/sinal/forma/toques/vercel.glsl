/* Os degraus acendem embaixo da mão, a escada gira com ela e o toque desce pela espiral. */
float n1=perto(p.xy,.34);p.z*=1.+1.2*n1;p.w=mix(p.w,2.,step(r.y,n1*.6));float c=anel(p.xy,.9,6.);p.z*=1.+1.8*c;p.w=mix(p.w,1.,step(r.y,c*.8));
