/* A cortina junta e sobe onde o ponteiro está. */
float dx=p.x-T.x;float c=exp(-dx*dx*3.2)*Tf;p.x-=dx*c*.42;p.y+=max(0.,p.y+.48)*c*.75;p.z*=1.+1.1*c;float k2=exp(-sq((abs(p.x-K.x)-K.z*1.1)*4.))*max(0.,1.-K.z/2.);p.y+=k2*.16;p.z*=1.+1.6*k2;p.w=mix(p.w,2.,step(r.y,k2*.8));
