/* A tinta fresca segue a mão, e o toque respinga. */
float n1=perto(p.xy,.26);p.xy+=(Vm*.10+vec2(0.,.02))*n1*p.w;p.z*=1.+.7*n1;p.xy=salta(p.xy,.12,1.1);
