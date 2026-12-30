/* A pele da gota: ondula embaixo do ponteiro, estica quando se aperta. */
vec2 dd=p.xy-T;float l=length(dd)+.001;p.xy+=dd/l*sin(l*27.-t*7.)*.026*exp(-l*l*6.)*Tf;p.xy+=T*.10*Tf;p.xy=mix(p.xy,T,exp(-l*l*7.)*aperta*.62);float c=anel(p.xy,.8,6.);p.xy+=normalize(p.xy-K.xy+1e-4)*c*.10;p.z*=1.+c+.7*perto(p.xy,.3);
