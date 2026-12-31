/* A gravidade do ponteiro torce as estrelas de perto; o toque é uma supernova. */
float n1=perto(p.xy,.34);p.xy=giraEm(p.xy,T,n1*2.1);p.xy=mix(p.xy,T,n1*.22);p.z*=1.+.8*n1;float c=anel(p.xy,.95,5.);p.xy+=normalize(p.xy-K.xy+1e-4)*c*.14;p.z*=1.+2.2*c;p.w=mix(p.w,1.,step(r.y,c));
