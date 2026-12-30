float id=floor(a*2600.),l=fract(a*2600.);vec4 h=fract(sin(vec4(id*12.9898,id*78.233,id*37.719,id*4.581))*43758.5453);
if(d>.93){float v=pow(b,.8),la=.155*pow(1.-v,.62)*(1.+.30*sin(v*17.+t*.5));float l2=c*2.-1.;
 return vec4(-1.34+la*l2+.045*sin(v*7.+t*.6)*v,-.72+v*1.26,(.10+.55*smoothstep(.55,1.,abs(l2))+.35*pow(.5+.5*sin(l2*9.+v*26.-t*.8),4.)),step(fract(d*91.),.72)*2.);}
float vi=fract(h.z+t*.055*(.6+h.w)*(1.+vz*2.));vec2 p=vec2((h.x*2.-1.)*1.95,(h.y*2.-1.)*.72);
float serra=-.40+.10*sin(p.x*1.9+.5)+.05*sin(p.x*4.3);
if(p.y<serra){float k=(p.y+.72)/(serra+.72);float x=p.x+(l-.5)*.20;float y=mix(-.72,-.40+.10*sin(x*1.9+.5)+.05*sin(x*4.3),k)+n*.006;
 if(h.w>.90&&abs(p.x-.35)<.75){vec2 q=vec2(p.x,mix(-.66,serra-.05,k));return vec4(q+(vec2(b,c)-.5)*vec2(.030,.034),.95,1.);}
 return vec4(x,y,(.30+.75*k*k)*(1.-smoothstep(1.4,1.95,abs(x))),h.w<.8?2.:0.);}
float an=(vi-.5)*.55+(l-.5)*.17;for(int i=0;i<6;i++)p+=normalize(ceu(p))*an/6.;vec2 dd=normalize(ceu(p));p+=vec2(-dd.y,dd.x)*n*.0095;
float g=0.;for(int i=0;i<9;i++){vec3 e3=ESTRELAS[i];float q=length(p-e3.xy)/e3.z;g=max(g,exp(-q*q*1.6)*(.88+.12*sin(t*1.7+float(i)*2.)));}
float cip=.155*pow(max(0.,1.-(p.y+.72)/1.26),.62);float fora=step(cip*1.05,abs(p.x+1.34));
float w3=h.w<g*1.35?1.:h.w<.70?2.:h.w<.92?0.:1.5;
return vec4(p,sin(vi*3.1416)*(.62+.75*h.z+g*1.5)*(1.-.5*abs(n))*fora*(1.-smoothstep(1.45,1.95,abs(p.x)))*smoothstep(.80,.60,p.y)*(1.+vz*.4),w3);
