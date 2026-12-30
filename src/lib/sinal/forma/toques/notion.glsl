/* O ponteiro folheia: para um lado as páginas vão, para o outro voltam. */
p.z*=1.+.8*perto(p.xy,.34);p.xy+=vec2(0.,.12*impulso(1.2)*r.w);
