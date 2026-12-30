float gi=t*.045+giro;
if(c<.40){float R=sqrt(a)*.285,h=b*P;vec2 p=vec2(cos(h),sin(h))*R;
 float ta=.5+.5*sin((p.y+.03*sin(p.x*13.+t*.4))*105.);float so=smoothstep(-.28,.26,p.x*.7-p.y*.7);
 float corte=step(so*.92,ta);float bo=smoothstep(.262,.272,R);return vec4(p,max(corte*.62,bo),step(d,.0+.85*(1.-bo)));}
float k=floor(a*24.),u=pow(b,.85),l=fract(a*24.)*2.-1.;float par=mod(k,2.);
float ang=(k+.0)*P/24.+gi;float C=par<.5?.40+.03*sin(t*.7+k)+vz*.10:.25+.02*sin(t*.9+k*2.);
float r0=.325,rr=r0+u*C;float la=par<.5?.052*(1.-u)*(.35+u*1.6)*1.5:.030*(1.-u*.9);
float tr=la*l+(par<.5?sin(u*8.5-t*1.5+k)*.020*u:0.);
if(par<.5&&c>.80){float q=floor(c*40.)*.1;tr=la*(l>0.?1.:-1.)*1.5+sin(u*8.5-t*1.5+k)*.020*u;}
vec2 e1=vec2(cos(ang),sin(ang));rr+=u*(.26*pow(max(0.,dot(e1,normalize(T+1e-4))),5.)*Tf*min(1.,length(T)*2.)+.18*impulso(1.4)*(.5+.5*sin(k*2.4)));return vec4(e1*rr+vec2(-e1.y,e1.x)*tr,(.50+.35*step(.72,abs(l)))*(1.-.25*u),par);
