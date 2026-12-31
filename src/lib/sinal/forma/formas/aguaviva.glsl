float pu=sin(t*1.45),sob=.05*sin(t*1.45-1.1)+.03*sin(t*.4),h=b*P;float ro=1.+.10*pu;
if(d<.50){float v=pow(a,.62);float R=.45*sin(v*1.92)*mix(1.,ro,v);float y=.50-.50*(1.-cos(v*1.55))*(1.-.07*pu)+sob;vec3 p=vec3(cos(h)*R,0.,sin(h)*R);p=ry(p,t*.12);float fr=p.z/.45;
 float ri=pow(.5+.5*cos(h*16.),10.);float bo=pow(1.-abs(fr),2.);y+=.028*sin(h*16.)*smoothstep(.90,1.,v)-.10*fr*v*.5;
 return vec4(p.x*1.18,y,(.10+.34*ri+.42*bo*(1.-.4*v)+smoothstep(.965,1.,v)*.8+exp(-v*6.)*.3)*(.6+.4*fr),step(c,.35+.5*v));}
if(d<.68){float k=floor(c*5.),v=a;float an=k*P/5.+t*.12;float x=cos(an)*.12*(1.-.3*v)+sin(v*5.-t*1.3+k*1.7)*.10*v;float la=.055*(1.-v)*(1.+.6*sin(v*34.-t*2.+k));return vec4(x*1.1+(b*2.-1.)*la,.20-v*.74+sob,(.30+.4*smoothstep(.7,1.,abs(b*2.-1.)))*(1.-v),step(fract(d*51.),.75)*2.);}
float k=floor(c*22.),v=pow(a,.85);float an=k*P/22.+t*.12;vec3 p=vec3(cos(an),0.,sin(an))*.43*ro;float le=.70+.28*sin(k*2.4);
float x=p.x*1.18*(1.-.35*v)+sin(v*7.-t*1.45+k*.8)*.09*v+sin(v*15.-t*2.+k)*.018*v;return vec4(x+n*.0022,-.02-.05*p.z+sob-v*le*.78,(.62*(1.-v)+.05)*(.65+.35*p.z/.43)*(1.+vz*.5),step(fract(d*51.),.35+.4*v)*2.);
