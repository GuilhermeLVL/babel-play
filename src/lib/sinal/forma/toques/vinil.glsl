/* Arrastar faz o disco ir e voltar, e o sulco salta embaixo da agulha. */
float n1=perto(p.xy,.24);p.y+=sin(length(p.xy)*70.-t*12.)*.024*n1;p.z*=1.+1.5*n1;p.w=mix(p.w,1.,step(r.y,n1*.8));float c=anel(p.xy,.8,7.);p.y+=c*.09;p.z*=1.+c;
