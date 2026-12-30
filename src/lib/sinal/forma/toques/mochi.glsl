/* Aperte e ele amassa; solte e ele treme. */
vec2 dd=p.xy-T;p.xy-=dd*exp(-dot(dd,dd)*4.)*.30*Tf;float tr=sin(K.z*13.)*exp(-K.z*2.2)*.20*(1.-aperta);p.y=(p.y+.42)*(1.-.44*aperta+tr)-.42;p.x*=1.+.24*aperta-tr*.6;
