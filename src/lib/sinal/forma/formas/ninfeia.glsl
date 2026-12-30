if(d<.60){float i=floor(c*11.);vec3 h=fract(sin(vec3(i*12.99+1.,i*78.23+2.,i*37.7+3.))*4375.85);float z=(i+.5)/11.;float cx=(h.x*2.-1.)*(1.62-.25*z)+.05*sin(t*.22+i),cy=-.52+z*.80;float R=(.30-.17*z)*(.75+.5*h.y);
 float an=b*(P-.55)+.28+h.z*P+.05*sin(t*.3+i);float ro=sqrt(a);float bo=smoothstep(.93,1.,ro);float ve=pow(.5+.5*cos(an*13.),18.)*.45;
 float on=.010*sin(cx*5.-t*1.1);vec2 p=vec2(cx+cos(an)*ro*R,cy+sin(an)*ro*R*.34+on);
 return vec4(p,1.5*(.13+.62*bo+ve*(1.-ro*.4)+.10*sin(an+1.)),step(fract(d*77.),.84-.4*bo));}
if(d<.76){float i=floor(c*3.);vec2 ce=i<1.?vec2(-.52,-.17):i<2.?vec2(.72,.02):vec2(.16,-.38);float es=i<1.?1.25:i<2.?.85:1.05;float j=floor(b*3.),m=floor(a*9.),q=fract(a*9.)*2.-1.,u=pow(fract(b*3.),.7);
 float ab=.30+.36*j+.10*sin(t*.4+i)+vz*.2;float an=(m+j*.5)*P/9.+t*.03;float la=.30*sin(3.1416*pow(u,.8)*.96);float r1=u*.17*cos(1.45-ab)*1.25,z=u*.17*sin(1.45-ab);
 vec3 p=vec3(cos(an+q*la)*r1,z,sin(an+q*la)*r1);p=rx(p,.45);return vec4(ce+p.xy*es+vec2(0.,.01*sin(t*1.1+i)),.20+.75*smoothstep(.75,1.,abs(q))+.25*u,step(fract(d*77.),.78)*2.);}
float id=floor(a*900.),l=fract(a*900.);vec3 h=fract(sin(vec3(id*12.9898,id*78.233,id*37.719))*43758.5);float z=pow(h.y,1.3);vec2 p=vec2((h.x*2.-1.)*1.9+(l-.5)*(.24-.12*z)+.03*sin(t*.3+h.z*9.),-.66+z*1.18+n*.0028);
float ond=.5+.5*sin(p.x*3.+sin(p.y*9.+t*.5)*1.6-t*.4+h.z*3.);return vec4(p,(.18+.62*ond*ond)*(1.-smoothstep(1.2,1.9,abs(p.x)))*(1.-.45*z)*(1.+vz),h.z<.45?2.:h.z<.75?0.:1.);
