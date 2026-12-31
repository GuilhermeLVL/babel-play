/* O ponteiro também transmite: as ondas dele cruzam as da antena. */
vec2 dd=p.xy-T;float l=length(dd)+.001,c=pow(.5+.5*sin(l*24.-t*9.),3.)*exp(-l*l*2.2)*Tf;p.xy+=dd/l*c*.045;p.z*=1.+1.5*c;p.w=mix(p.w,1.,step(r.y,c));float k2=anel(p.xy,1.1,6.);p.xy+=normalize(p.xy-K.xy+1e-4)*k2*.10;p.z*=1.+1.6*k2;
