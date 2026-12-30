/* Os andares giram com a mão, e as janelas acendem perto dela. */
float n1=perto(p.xy,.26);p.z*=1.+2.0*n1;p.w=mix(p.w,1.,step(r.y,n1*.9));p.xy=salta(p.xy,.22,1.7);
