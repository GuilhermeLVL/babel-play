/* A flor abre quando o ponteiro chega, e o toque solta pólen. */
p.z*=1.+.9*perto(p.xy,.32);vec3 z=solto();if(r.w>.95&&K.z<2.8){float u=K.z/2.8;p.xy+=vec2((z.x-.5)*1.5*u+sin(u*9.+z.y*20.)*.06,u*(.35+.6*z.y));p.z=(1.-u)*1.1;p.w=2.;}
