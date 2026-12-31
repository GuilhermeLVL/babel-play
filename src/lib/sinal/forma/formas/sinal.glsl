float k=floor(b*9.),x=(a*2.-1.)*2.15,en=exp(-x*x*.85),q=k/8.-.5;
  float y=sin(x*4.2-t*1.1+q*2.4)*.34+sin(x*9.1+t*1.7-q*3.)*.13*(.5+vz*1.6)+sin(x*2.1-t*.6)*.12;
  y=y*en*(.62+vz*.75)*(1.-abs(q)*.55)+g(n)*(.012+.10*en*c*c);
  float f=smoothstep(.55,1.,sin(x*1.3-t*.8+q*1.2))*en;
  return vec4(x,y,(.10+.90*en)*(1.-abs(q)*.7)*fim(x,2.1),step(c,f*.95));
