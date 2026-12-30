float fo=.43,cc=.452+.050*sin(t*.62)+vz*.015;float s1=a<.5?-1.:1.,u=fract(a*2.);float f2=fo*fo,c2=cc*cc;
float hi=sqrt(f2+c2),lo=cc<fo?sqrt(f2-c2):0.;float x=lo>0.?mix(lo,hi,.5-.5*cos(u*3.14159)):hi*sin(u*1.5708);
float y2=sqrt(4.*f2*x*x+c2*c2)-x*x-f2;float y=sqrt(max(y2,0.));float h=b*P;
float S0=x*x+y*y+f2;vec3 no=normalize(vec3(x*(S0-2.*f2)*s1,y*S0*cos(h),y*S0*sin(h))+1e-6);
vec3 p=vec3(x*s1,y*cos(h),y*sin(h));float pu=sin(t*1.24+x*s1*.9);
p.y*=.92-.07*pu;p.x*=1.06+.045*pu;p*=1.36;p.y=max(p.y,-.40+.02*pu)+.02;
p=ry(p,.22*sin(t*.2));float fr=step(0.,no.z);
float lz=smoothstep(-.55,1.,dot(no,normalize(vec3(-.5,.75,.55))));float bo=pow(1.-abs(no.z),3.);
float br=(.16+1.55*lz*lz*lz+.30*bo)*fr;if(c>.93){float q=sqrt(d);return vec4(cos(h)*q*.98,-.47+sin(h)*q*.055,.26*(1.-q),0.);}
return vec4(p.x,p.y+p.z*.05+n*.002,br,step(d,smoothstep(-.35,.35,x*s1+.12*sin(t*.4))*.85));
