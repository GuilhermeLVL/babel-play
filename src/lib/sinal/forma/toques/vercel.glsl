/* O cubo se abre perto do ponteiro, vira com a mão e explode no toque. */
float n1=perto(p.xy,.34);p.z*=1.+1.5*n1;p.w=mix(p.w,2.,step(r.y,n1*.8));
