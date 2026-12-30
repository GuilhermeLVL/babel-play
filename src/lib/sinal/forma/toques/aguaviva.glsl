/* Ela nada até a mão, com os tentáculos atrás. */
float la=smoothstep(-.75,.35,p.y);p.xy+=T*vec2(.62,.42)*Tf*(.35+.65*la);float c=impulso(1.5);p.y+=c*.20*la;p.x*=1.+c*.16*(1.-la)-c*.10*la;p.z*=1.+c*.7+.6*perto(p.xy,.3);
