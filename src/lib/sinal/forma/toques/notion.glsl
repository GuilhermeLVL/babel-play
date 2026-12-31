/* As páginas se levantam embaixo da mão, e o toque faz o livro inteiro virar uma. */
float n1=perto(p.xy,.36);p.y+=.05*n1*(.4+.6*r.w);p.z*=1.+.6*n1;p.xy+=vec2(.10*sin(K.z*5.),.14)*impulso(1.2)*r.w*smoothstep(-.4,.4,p.y);
