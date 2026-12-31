/* Aperte e ele amassa; solte e ele treme. */
vec2 dd=p.xy-T;p.xy-=dd*exp(-dot(dd,dd)*7.)*.20*Tf;float tr=sin(K.z*13.)*exp(-K.z*2.2)*.12*(1.-aperta);p.y=(p.y+.66)*(1.-.30*aperta+tr)-.66;p.x*=1.+.12*aperta-tr*.4;
