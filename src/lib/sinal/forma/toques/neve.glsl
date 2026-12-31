/* O cristal gira com o arrasto, cresce perto do ponteiro e se parte no toque. */
float n1=perto(p.xy,.26);p.z*=1.+1.6*n1*(.6+.4*sin(t*8.+r.z*50.));float c=impulso(2.4);p.xy+=normalize(p.xy+1e-4)*c*c*(.10+.55*solto().y*solto().z)-vec2(0.,c*.22*solto().x);p.w=mix(p.w,1.,step(r.y,n1));
