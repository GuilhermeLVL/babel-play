float sg=c<.5?-1.:1.;float fl=.55+.50*sin(t*1.25)*(.7+.3*sin(t*.31))+vz*.3*sin(t*9.)+.42*sin(t*10.)*max(impulso(2.8),Tf*smoothstep(.05,.5,length(T)));float su=.03*sin(t*1.25-1.4);
if(d>.955){float v=a*2.-1.;float an=b*P;if(d>.985){float s=a;return vec4(sg*(.02+.20*s*s),.20+.26*s+su,.6*(1.-.5*s),0.);}return vec4(cos(an)*.020*(1.-v*v*.8),v*.23-.02+su,.65,step(c,.3));}
bool cima=b<.60;float u=cima?b/.60:(b-.60)/.40;float f0,r1;
if(cima){f0=mix(-.10,1.22,u);r1=1.02*pow(sin(3.1416*pow(u,.78)*.93+.10),.42)*(.80+.22*cos((f0-.72)*2.2));}
else{f0=mix(-1.42,-.06,u);r1=.66*pow(sin(3.1416*pow(u,.85)*.92+.12),.45)*(.92+.05*cos(f0*15.));}
bool con=d<.13;float q=con?1.:sqrt(a);float nv=cima?7.:6.;float vk=fract(u*nv);float ve=exp(-min(vk,1.-vk)*30.)*smoothstep(.12,.3,q);
vec2 p=vec2(cos(f0),sin(f0)*.80)*r1*q;float ma=smoothstep(.76,.84,q);float pin=ma*(1.-smoothstep(.10,.24,length(vec2((vk-.5)*1.,(q-.91)*3.))));
float oc=exp(-sq((q-(cima?.55:.50))*8.)-sq((u-.52)*(cima?7.:6.)));vec3 z=vec3(p.x*cos(fl),p.y,p.x*sin(fl));z.x+=.012;z.x*=sg;z=rx(ry(z,.30*sin(t*.27)),-.30);
float es=.5+.5*sin(q*70.);float br=con?.85:(ma>.5?.16+pin*.9:.12+.20*es*es*(1.-q*.3)+ve*.55+oc*.8);
return vec4(z.x*1.05,z.y+.02+su,br,con?0.:pin>.4?0.:oc>.4?2.:ma>.5?step(d,.5):ve>.5?0.:1.);
