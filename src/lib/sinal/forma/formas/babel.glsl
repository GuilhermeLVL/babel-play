float h=b*P,v=a;
if(d>.95){float q=fract(b*7.+t*(.05+.05*c));return vec4(cos(h+q*7.)*(.15*(1.-q)+.012)*1.2,.40+q*.32+sin(h+q*7.)*.035*(1.-q),(1.-q)*.40*sin(min(q*8.,1.57)),step(c,.6));}
float R=.56*(1.-v*.76),tu=v*6.-h/P,f=fract(tu);float vao=26.-floor(v*6.)*3.;
float u=fract(h*vao/P)-.5;float topo_=.60+.16*sqrt(max(0.,1.-sq(u/.27)));
bool arco=abs(u)<.27&&f<topo_&&f>.10;
float bor=max(exp(-abs(abs(u)-.27)*34.)*step(f,.62),exp(-abs(f-topo_)*22.)*step(abs(u),.29));
R*=1.+.035*(1.-f);if(arco)R*=.93;
vec3 p=vec3(cos(h)*R,0.,sin(h)*R);p=ry(p,t*.16+giro+T.x*1.5*exp(-sq((-.54+v*.98-T.y)*4.5))*Tf);float fr=smoothstep(-.25,.35,p.z/R);
float y=-.54+v*.98;vec3 k=rx(vec3(p.x,0.,p.z),.26);
float lu=.55+.65*smoothstep(-.6,.9,-p.x/R);
float br=arco?.22+.80*(.5+.5*sin(floor(h*vao/P)*7.1+floor(tu)*3.3+t*.8))*(.6+vz):.34+.95*bor+exp(-f*24.)*.9+exp(-(1.-f)*30.)*.35;
return vec4(k.x*1.18,y+k.y,br*lu*(.10+.90*fr)*(1.-smoothstep(.90,1.,v))*(1.-.45*v),arco?1.:0.);
