/* A mão na água: anéis em volta dela, e as folhas balançam. */
vec2 dd=(p.xy-T)*vec2(1.,2.6);float l=length(dd)+.001;float c=sin(l*20.-t*6.)*exp(-l*l*2.4)*Tf;p.y+=c*.026;p.z*=1.+1.1*max(c,0.);vec2 d2=(p.xy-K.xy)*vec2(1.,2.6);float k2=exp(-sq((length(d2)-K.z*.75)*7.))*max(0.,1.-K.z/2.2);p.y+=k2*.05;p.z*=1.+2.2*k2;p.w=mix(p.w,0.,step(r.y,k2));
