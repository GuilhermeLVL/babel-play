if(c<.05){float y=(b*2.-1.)*.17;return vec4(n*n*n*.006,y,1.,step(d,.4));}
float j=floor(b*5.),vi=fract((j+.0)/5.+t*.045);float L=.16+1.30*vi;float m=floor(c*18.);float fi=m*P/18.+t*.09+j*.17;
float th=.02+a*3.10;float s=sin(th),r1=L*s*s;vec3 p=vec3(r1*s*cos(fi),r1*cos(th)*1.12,r1*s*sin(fi));p=rx(p,.30);
float ond=pow(.5+.5*sin(th*7.-t*2.2+j),6.);float fr=.45+.55*smoothstep(-.8,.7,p.z/L);
p+=vec3(n*n*n*.012*L)*(1.+vz*2.);float bo=smoothstep(0.,.12,vi)*(1.-smoothstep(.55,1.,vi));
return vec4(p.x*1.12,p.y,(.15+.55*ond+.05*(1.-s))*fr*bo*(1.+vz*.5)*smoothstep(-.05,.55,s)*1.15,step(d,ond*.85));
