/* A mão faz um redemoinho novo no céu, e as pinceladas acendem. */
float n1=perto(p.xy,.24);p.z*=1.+1.3*n1;p.w=mix(p.w,1.,step(r.y,n1*.9));float c=anel(p.xy,.85,6.);p.xy+=normalize(p.xy-K.xy+1e-4)*c*.09;p.z*=1.+1.8*c;p.w=mix(p.w,1.,step(r.y,c));
