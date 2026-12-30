float z=a*2.-1.,h=b*P,s=sqrt(1.-z*z);vec3 p=vec3(s*cos(h),z,s*sin(h));
  float o=sin(p.x*2.1+t*.7)*sin(p.y*1.9-t*.5)*.055+sin(p.y*7.+sin(p.x*3.+t*.6)*1.6-t*1.1)*.020+sin(p.z*5.-p.x*4.+t*.9)*.014;o+=vz*.13*sin(p.y*9.-t*5.)*(.5+.5*p.x);
  p*=(.66+o)*(1.-g(abs(n))*.12*c);p=ry(rx(p,.35),t*.12);float bo=1.-abs(p.z)/.62;
  float lu=smoothstep(.1,.75,dot(normalize(p),normalize(vec3(-.55,.6,.55))));
  return vec4(p.xy,.12+.75*bo*bo+lu*.55,step(c,smoothstep(.15,.9,dot(normalize(p),normalize(vec3(.6,-.65,.1))))*.9));
