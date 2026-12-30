float fl=sin(t*.85),ay=.30+.40*fl+vz*.15+.30*sin(t*7.5)*max(Tf*exp(-dot(T,T)*1.2),impulso(2.6)),az=.92-.20*abs(fl);float bo=.03*sin(t*.85-1.2);
vec3 T=vec3(-.92,.34+bo*.6,0.),NK=vec3(.66,.56-bo*.6,0.),K=vec3(.92,.34-bo*.6,0.),Bx=vec3(0.,-.30,0.),F=vec3(.30,.02,.05),Q=vec3(-.30,.02,.05),M=vec3(0.,.12,0.),W=vec3(-.16,ay,az);
float sg=fract(c*50.)<.5?-1.:1.;vec3 A1,B1,C1;float to=0.;
if(c<.46){W.z*=sg;if(b<.5){A1=Q;B1=M;}else{A1=M;B1=F;}A1.z*=sg;B1.z*=sg;C1=W;to=b<.5?.0:.35;}
else if(c<.60){A1=vec3(-.30,.02,.04*sg);B1=T;C1=vec3(.04,-.26,.0);to=.15;}
else if(c<.76){A1=vec3(.30,.02,.04*sg);B1=NK;C1=vec3(-.02,-.26,.0);to=.3;}
else if(c<.81){A1=NK;B1=K;C1=mix(NK,vec3(.30,.02,0.),.24);to=1.;}
else{A1=vec3(-.30,.02,.09*sg);B1=vec3(.30,.02,.09*sg);C1=Bx;to=.1;}
float r1=sqrt(a),r2=c<.46?fract(b*2.):b;vec3 ba=vec3(1.-r1,r1*(1.-r2),r1*r2);
bool ar=d<.30;if(ar){float e3=floor(d*10.);if(e3<1.)ba=vec3(a,1.-a,0.);else if(e3<2.)ba=vec3(0.,a,1.-a);else ba=vec3(1.-a,0.,a);}
vec3 p=A1*ba.x+B1*ba.y+C1*ba.z;p.y+=bo-.06;float gy=.62+.22*sin(t*.22)-T.x*.75*Tf+giro;
vec3 no=normalize(cross(B1-A1,C1-A1));no=rx(ry(no,gy),.24);float lz=abs(dot(no,normalize(vec3(-.45,.75,.5))));p=rx(ry(p,gy),.24);
return vec4(p.x*1.05,p.y+fract(d*83.)*.0024,ar?.80:.09+.62*lz*lz,ar?0.:step(fract(d*57.),.30+.5*to));
