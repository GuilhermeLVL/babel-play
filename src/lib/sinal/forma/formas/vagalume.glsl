/* A clareira: os vaga-lumes passeiam e piscam, a samambaia e o capim balançam, e o bosque fica quieto. */
if(mapa>.85){fundo=.85;vec2 z=q;q+=vec2(sin(t*.47+z.x*2.6+z.y*2.),cos(t*.39+z.x*2.2-z.y*2.7))*vec2(.085,.060)*(1.+vz);q+=(T-q)*.55*exp(-dot(T-q,T-q)*2.6)*Tf;float pi=pow(.5+.5*sin(t*1.25+z.x*6.+z.y*4.),1.6);
if(d>.72){float h=b*P;q+=vec2(cos(h),sin(h))*.040*c*c;return vec4(q,W.w*.55*pi,1.);}return vec4(q,W.w*(.30+1.35*pi+vz*.5),1.);}
if(d>.9965){fundo=.9;float k=floor(c*22.),s=k*2.39;vec2 z=vec2(sin(t*.13+s)*1.15+.16*sin(t*.41+s*3.),-.05+.36*sin(t*.17+s*1.7));q=mix(z,T+vec2(cos(s+t),sin(s+t))*.16,.7*Tf*step(.4,fract(s)));float h=a*P;q+=vec2(cos(h),sin(h))*b*b*.016;return vec4(q,1.5*pow(.5+.5*sin(t*1.1+s*4.),2.),1.);}
if(mapa>.12){fundo=.55+.35*mapa;float h=(mapa-.2);q.x+=h*(.055*sin(t*.8+q.x*3.)+.018*sin(t*2.+q.x*9.));return vec4(q,W.w,co);}
fundo=.22;return vec4(q,W.w*(.90+.16*sin(q.x*3.-t*.4)),co);
