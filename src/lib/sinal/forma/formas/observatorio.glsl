float R=pow(a,.62);float k=floor(b*2.),q=fract(b*2.);
if(c<.16){float z=d*2.-1.,h=b*P;float rr=.17*pow(a,.75);vec3 p=vec3(cos(h)*sqrt(1.-z*z),z*.72,sin(h)*sqrt(1.-z*z))*rr;p=rx(p,1.02);return vec4(p.x*1.3,p.y,.75*(1.-a*.5),step(fract(d*31.),.65));}
bool sol=c>.88;float es=pow(abs(q*2.-1.),2.3)*sign(q-.5)*(.95-.35*R);
float h=k*3.14159+es*1.25+(sol?q*6.:0.)-log(R+.055)*2.05-t*.075-giro;
vec3 p=vec3(cos(h),0.,sin(h))*R*.80;p.y=n*n*n*.045*(1.2-R)+vz*.03*sin(R*18.-t*4.);p=rx(p,1.02+.05*sin(t*.13)-T.y*.35*Tf);
p=vec3(p.x*cos(.18)-p.y*sin(.18),p.x*sin(.18)+p.y*cos(.18),p.z);
float cl=pow(.5+.5*sin(h*3.+R*22.),2.);float pis=step(.985,d)*(.6+.6*sin(t*3.+a*90.));
return vec4(p.x*1.42,p.y,(sol?.16:.24*(1.-.8*abs(es))+.38*exp(-R*2.8)+.30*cl*(1.-abs(es)))*(1.-smoothstep(.72,1.,R))+pis,sol?step(d,.3):(d<.42*(1.-abs(es))+.1?1.:(d>.86?2.:0.)));
