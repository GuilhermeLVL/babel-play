float q=.17+.83*sqrt(a),k=floor(q*64.)/64.,h=b*P+t*.55;k+=n*.0022+vz*.012*sin(h*6.+k*30.);
  vec3 p=vec3(cos(h)*k,0.,sin(h)*k)*.98;
  float th=mod(h+giro,P),l1=pow(abs(cos(th*.5-.55+.16*sin(t*.4))),34.),l2=pow(abs(cos(th*.5-.55-P*.25+.16*sin(t*.4))),34.);
  p=rx(p,.62+.03*sin(t*.3));bool se=k<.34;p.y+=vz*.05*sin(k*26.-t*7.);
  return vec4(p.x,p.y+.02,se?.62:.10+(l1+l2*.75)*1.9*(.6+.4*c),se?step(c,.92):0.);
