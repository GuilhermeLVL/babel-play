vec3 ce=vec3(floor(a*3.),floor(b*3.),floor(c*3.))-1.;float fo=.5+.5*sin(t*.42);fo=fo*fo*(3.-2.*fo);float vao=.012+.135*fo+vz*.05+.13*Tf*exp(-dot(T,T)*2.)+.34*impulso(1.8);
float u=fract(a*3.),v=fract(b*3.),w4=fract(c*3.)*3.;vec3 q;bool ar=d<.40;
if(ar){float e4=floor(d/.40*4.);vec2 k2=vec2(mod(e4,2.),floor(e4*.5))*2.-1.;q=vec3(u*2.-1.,k2);}
else{q=vec3(u*2.-1.,v*2.-1.,fract(d*41.)<.5?-1.:1.);}
q=w4<1.?q:w4<2.?q.yzx:q.zxy;float me=.128;vec3 p=ce*(me*2.+vao)+q*me;
float g2=t*.20+giro+T.x*.55*Tf;p=ry(p,.785+g2);p=rx(p,.56-T.y*.45*Tf);vec3 nq=ry(ce,.785+g2);
float va=sin(t*.5)*1.1;float lz=exp(-sq(p.x*.7+p.y*.7-va)*14.);float fr=smoothstep(-.60,.55,p.z);
bool nuc=dot(ce,ce)<.5;return vec4(p.xy+n*.0010,(ar?.13+.52*fr:.030+.12*fr)+lz*(ar?.75:.34)+(nuc?.45*fo:0.),nuc?2.:0.);
