if(d>.94){float q=(d-.94)*16.6,v=fract(b+t*(.018+.030*q));float x=(a*2.-1.)*2.1+sin(t*.35+c*40.)*.05+v*.16;
   return vec4(x,.80-v*1.62,sin(v*3.1416)*(.25+.75*q)*exp(-x*x*.75)*.95,0.);}
  float w6=a*12.,k=floor(w6),lado=mod(k,2.)*2.-1.,ang=floor(k*.5)*P/6.,u=fract(w6),q=fract(d*37.)*2.-1.;
  float cresce=.86+.14*sin(t*.22)+vz*.10+.10*Tf*exp(-dot(T,T)*1.5),f=q*q*q;vec2 z;float lz=1.;
  if(c<.17){float l=pow(u,.8);z=vec2(l*cresce,f*(.013-.007*l));lz=1.15;}
  else if(c<.86){float j=floor(b*11.),v=fract(b*11.),p=(j+1.6)/12.6;
   float len=(.36*sin(3.1416*pow(p,.72))+.03)*(.62+.38*sin(j*2.4+t*.31))*(1.+vz*.35);
   vec2 di=vec2(.5,.866);
   if(c<.56){z=vec2(p*cresce,0.)+di*len*v+vec2(-.866,.5)*f*.007*(1.2-v);lz=1.05-.45*v;}
   else{float g2=floor(u*4.),h=(g2+1.)/5.,v2=fract(u*4.),l2=len*.36*(1.-h*.55);vec2 d2=(c<.71)?vec2(1.,0.):vec2(-.5,.866);
    z=vec2(p*cresce,0.)+di*len*h+d2*l2*v2+f*.004;lz=(.80-.45*v2)*(1.-.55*p);}}
  else{float an=floor(b*4.),R0=.085+.062*an+.006*sin(t*.4+an);z=vec2(R0*.866/.866,0.)+vec2(-.5,.866)*R0*.5*u;z+=f*.004;lz=.75-.10*an;}
  z.y*=lado;z*=.73;z+=vec2(q,fract(d*53.)*2.-1.)*step(.93,fract(d*71.))*.030;float cs=cos(ang+t*.045+giro),sn=sin(ang+t*.045+giro);vec3 p=vec3(z.x*cs-z.y*sn,z.x*sn+z.y*cs,f*.012);
  float lu=exp(-sq(dot(p.xy,vec2(.8,.6))-sin(t*.38)*1.05)*9.);
  p=ry(rx(p,.34*sin(t*.21)),.52*sin(t*.17+.6));
  return vec4(p.x,p.y+.02,lz*(.30+.85*lu),step(fract(d*91.),.10+.60*lu));
