/* A máquina acende perto da mão, e o toque é uma ficha: o clarão corre por ela. */
float n1=perto(p.xy,.26);p.z*=1.+1.1*n1;float c=anel(p.xy,.9,6.);p.z*=1.+1.8*c;p.w=mix(p.w,1.,step(r.y,c*.8));
