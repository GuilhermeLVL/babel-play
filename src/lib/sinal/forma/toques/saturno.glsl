/* O ponteiro é uma lua: inclina os anéis e puxa as pedras de perto. */
float n1=perto(p.xy,.20);p.xy=mix(p.xy,T,n1*.48);p.xy=giraEm(p.xy,T,n1*1.4);p.z*=1.+1.3*n1;if(r.w>.985){float an=r.x*P,s=sqrt(r.y);p.xy=mix(p.xy,T+vec2(cos(an),sin(an))*.034*s,step(.35,Tf));p.z=mix(p.z,(.5+.7*r.z)*Tf,step(.35,Tf));}float c=anel(p.xy,.9,6.);p.xy+=normalize(p.xy-K.xy+1e-4)*c*.10;p.z*=1.+1.4*c;
