/* A mão na areia: levanta grão para onde vai, e o toque joga um punhado. */
float n1=perto(p.xy,.30);p.xy+=(Vm*.55+vec2(.02,.15*solto().y))*n1*solto().y*solto().z;p.z*=1.+.9*n1;p.xy=salta(p.xy,.30,2.1);
