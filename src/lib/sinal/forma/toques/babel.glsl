/* As janelas acendem perto da mão, e o toque solta poeira da pedra. */
float n1=perto(p.xy,.26);p.z*=1.+1.4*n1;p.w=mix(p.w,1.,step(r.y,n1*.7));p.xy=salta(p.xy,.20,1.5);
