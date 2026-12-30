if(d>.93){float v=fract(b+t*(.05+.06*c)*(1.+vz)),xx=-.55+v*2.3;float y0=.50*exp(-(sqrt(sq(xx+.30)+.012)-.11)*1.6)-.36;
 return vec4(xx,y0+.02+v*(.05+.22*a*a)+sin(xx*5.-t+a*9.)*.03*v,sin(v*3.1416)*.55*(1.-a*.6),step(c,.5));}
float x=(a*2.-1.)*1.95,pr=pow(b,1.7);float cr=.50*exp(-(sqrt(sq(x+.30)+.012)-.11)*1.6)-.36;
float y=mix(cr,-.60-.03*sin(x*2.),pr);
float al=clamp((y+.60)/.74,0.,1.),qd=1.-al;float crista=-.30+.42*sin(qd*3.0)*qd+.34*qd*qd;
float luzL=1.-smoothstep(-.012,.012,x-crista);
float on=.5+.5*sin((y*1.0+x*.22+sin(x*3.+y*5.)*.05)*95.-t*.35);
float bei=exp(-abs(x-crista)*26.)*.55+exp(-(cr-y)*34.)*.55;
float br=mix(.07+.10*on*on,.22+.62*on*on,luzL)*(1.-.75*pr)+bei*(1.-.6*pr);
return vec4(x,y+n*.003,br*exp(-x*x*.42)*fim(x,1.95),step(c,mix(.75,.22,luzL)));
