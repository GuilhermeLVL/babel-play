float k=floor(a*110.),th=k*P/110.+t*.10+giro,v=b;float tw=1.02+.42*sin(t*.23)+vz*.25+T.x*.85*Tf+1.2*impulso(2.4);
vec3 A1=vec3(cos(th+tw)*.58,.56,sin(th+tw)*.60),B1=vec3(cos(th-tw)*.58,-.56,sin(th-tw)*.60);
vec3 p=mix(B1,A1,v);
if(c>.90){float h=b*P,lado=d<.5?1.:-1.;p=vec3(cos(h)*.58,lado*.56,sin(h)*.58);}
p=rx(p,.36);p.x*=1.30;float fr=smoothstep(-.65,.60,p.z);
float br=(.07+.42*fr*fr);float bri=exp(-sq(v-fract(t*.09+.13*sin(th))*1.6+.3)*42.);
return vec4(p.xy+n*.0012,c>.90?.20+.5*fr:br+bri*(.25+.75*fr),step(d,c>.90?.0:.18+.75*bri));
