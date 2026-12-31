/* A corda: estica até o ponteiro, vibra com a mão e o toque corre para os dois lados. */
float n1=perto(vec2(p.x,mix(p.y,T.y,.75)),.36);p.y=mix(p.y,T.y,n1*.62*(.45+.55*r.z));p.y+=sin(p.x*30.-t*26.)*.05*n1*min(1.,length(Vm)*2.);float c=exp(-sq((abs(p.x-K.x)-K.z*1.35)*5.))*max(0.,1.-K.z/1.7);p.y+=c*.24*sin(K.z*24.)*(.4+.6*r.z);p.z*=1.+.6*n1+c;p.w=mix(p.w,1.,step(r.y,max(n1*.8,c)));
