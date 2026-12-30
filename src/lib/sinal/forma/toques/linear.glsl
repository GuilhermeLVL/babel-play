/* As linhas torcem com o ponteiro, e a luz fica onde ele está. */
float n1=perto(p.xy,.36);p.z*=1.+1.7*n1;p.w=mix(p.w,1.,step(r.y,n1));
