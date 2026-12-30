float inc=1.27+.05*sin(t*.12)-T.y*.30*Tf,gz=.36-T.x*.28*Tf;mat2 G=mat2(cos(gz),sin(gz),-sin(gz),cos(gz));vec3 so=normalize(vec3(-.75,.35,.62));
if(c<.40){float z=a*2.-1.,h=b*P,s=sqrt(1.-z*z);vec3 no=vec3(s*cos(h),z,s*sin(h));vec3 p=rx(no,inc-1.5708+.0);p=vec3(G*p.xy,p.z);
 float fx=.5+.5*sin(z*17.+sin(z*41.)*.9+.18*sin(h*3.-t*.4)*(1.+vz*4.));float lz=smoothstep(-.12,1.,dot(p,so));float bo=pow(1.-abs(p.z),3.)*.35;
 return vec4(p.xy*.45*vec2(1.,.94),1.7*(.035+(.22+.85*fx)*lz*lz+bo*lz)*step(-.02,p.z),step(d,.32+.4*fx));}
float r1=.575+.60*pow(a,.9);float an=b*P+t*.16/(r1*r1);float den=.5+.5*sin(r1*62.)*.55+.25*sin(r1*147.);float va=smoothstep(.006,.016,abs(r1-.915))*(1.-smoothstep(1.14,1.175,r1))*smoothstep(.575,.60,r1);
vec3 p=vec3(cos(an)*r1,n*.003+vz*.02*sin(r1*40.-t*6.),sin(an)*r1);p=rx(p,inc-1.5708+1.5708*0.);p=rx(vec3(cos(an)*r1,n*.003+vz*.02*sin(r1*40.-t*6.),sin(an)*r1),1.5708-inc+.0);p=vec3(G*p.xy,p.z);
float tras=step(length(p.xy/vec2(1.,.94)),.45)*step(p.z,0.);float som=smoothstep(.02,-.10,dot(p,so)+.0)*step(length(p-so*dot(p,so)),.45);
return vec4(p.xy,1.9*(.10+.62*den*den)*va*(1.-tras)*(1.-.88*som)*(.75+.35*p.z),r1>.915?step(d,.7)*2.:step(d,.45));
