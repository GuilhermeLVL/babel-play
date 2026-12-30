/* A pena é o ponteiro: a tinta fresca segue a mão, e a linha sobe até ela. */
float n1=exp(-sq((p.x-T.x)*3.4))*Tf;p.y+=(T.y-p.y)*.38*n1;p.z*=1.+.5*n1;p.xy=salta(p.xy,.16,1.3);
