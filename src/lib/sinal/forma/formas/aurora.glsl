float k=floor(b*3.),x=(a*2.-1.)*1.9,s=x*1.6+k*2.1;float dob=sin(s*1.7+t*.32)*.22+sin(s*3.9-t*.45+k)*.08;
  float X=x+dob*.9,al=pow(c,1.9),pe=.5+.5*sin(s*7.+t*.8+sin(s*2.3)*2.);float H=(.42+.42*pe)*(.75+vz*.6);
  float base=-.42+sin(s*1.1+t*.25)*.11+k*.10;float en=exp(-x*x*.42);
  return vec4(X,base+al*H+n*.006,(1.-al)*(.22+.78*pe)*en*1.25*fim(x,1.85),step(d,.35+.6*(1.-al)));
