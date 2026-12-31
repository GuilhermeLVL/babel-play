/* A fita torce com a mão, e o brilho fica embaixo dela. */
float n1=perto(p.xy,.30);p.z*=1.+1.6*n1;p.w=mix(p.w,1.,step(r.y,n1));
