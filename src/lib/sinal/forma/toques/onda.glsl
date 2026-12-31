/* A onda sobe e desce com a mão, e o toque espirra. */
float n1=perto(p.xy,.30);p.y+=sin(p.x*16.-t*8.)*.035*n1;p.z*=1.+.9*n1;p.xy=salta(p.xy,.34,2.4);
