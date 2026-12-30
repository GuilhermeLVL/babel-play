/* O ponteiro é o sol atrás do vidro, e a rosácea gira com o arrasto. */
vec2 dd=p.xy-T;float c=exp(-dot(dd,dd)*4.2);p.z*=mix(1.,.36+2.6*c,Tf);p.z*=1.+1.5*anel(p.xy,.8,5.);
