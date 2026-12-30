float s=a*P,lar=(b-.5);vec3 o=vec3(sin(s+t*.10)*1.05,sin(s*2.+t*.16)*.26,cos(s)*.5);float g1=s*1.5+t*.35+sin(s+t*.2)+T.x*1.5*Tf*sin(s)+2.4*impulso(2.6);
 vec3 nn=vec3(cos(g1)*.28,sin(g1),cos(g1)*.9);vec3 p=o+nn*lar*(.46+vz*.22)+n*.004;p=ry(rx(p,.22),sin(t*.11)*.5+giro);
 float lu=pow(abs(cos(g1+lar*2.2-.6)),7.);return vec4(p.xy,(.13+lu*.95)*(1.-smoothstep(.40,.5,abs(lar)))+.02,step(c,.30+lu*.55));
