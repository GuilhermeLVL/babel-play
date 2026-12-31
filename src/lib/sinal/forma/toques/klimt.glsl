/* Os galhos se enrolam em volta da mão, e o toque faz chover ouro. */
float n1=perto(p.xy,.30);p.xy=giraEm(p.xy,T,n1*1.5);p.z*=1.+1.4*n1;vec3 z=solto();if(r.w>.93&&K.z<2.8){float u=K.z/2.8;p.xy+=vec2(sin(u*7.+z.x*30.)*.08,.30*u-1.1*u*u*(.4+z.y));p.z=(1.-u)*1.4;p.w=1.;}
